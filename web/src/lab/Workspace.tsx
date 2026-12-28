import { LAB_WORDS } from '@climb/core'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

import { api, type Lab, type LabCheck, type LabRequest } from '@/api/client'
import { described } from '@/api/useLoaded'
import { WorkspacePanes } from '@/components/CodingWorkspace'
import type { EditorHandle } from '@/components/CodeEditor'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { clockOf, editedParts, heard, newer, usageOf, type Answered } from '@/lab/answered'
import { caseOf, caseRow, newerCheck, sentBy } from '@/lab/checked'
import { CANVAS, Diagram } from '@/lab/Diagram'
import { copiesAt, type Copy } from '@/lab/copying'
import { inputsOf, retyped, type Draft } from '@/lab/draft'
import { Edits, whyFailed, type Account, type Editable, type Edited } from '@/lab/edits'
import { EndCheck } from '@/lab/EndCheck'
import { Goal, type Asked } from '@/lab/Goal'
import { History, type Change } from '@/lab/history'
import { takes as takesOver, type Line } from '@/lab/inserting'
import { Names } from '@/lab/names'
import { parametersOf, withoutParameter, withParameter } from '@/lab/parameters'
import { keyOf, type Part } from '@/lab/part'
import { PartPanel } from '@/lab/PartPanel'
import { standing, usePlaces, type Moves } from '@/lab/places'
import { linesOf, presentIn, untouchedIn } from '@/lab/placing'
import type { Point } from '@/lab/parts'
import type { Adding, Adds } from '@/lab/pulling'
import { Answer } from '@/lab/Readings'
import { freeSpot } from '@/lab/spots'
import { Report } from '@/lab/Report'
import { tiersOf, type Tier } from '@/lab/tiers'
import { appliedRenames, draftRenames, following, seenNow, waitsOf, type Drafted, type Renamed, type Seen, type Takes } from '@/lab/waiting'
import { watch } from '@/lab/watch'
import { bodyOf, reversed, Wires, type SourceChange } from '@/lab/wires'

const MOVED = 409
// how long the typing rests before a connection follows a renamed input
const REST = 1000
const REFUSED = 422
const ACCOUNT: Account = {
  async read(lab) {
    const { data, error } = await api.GET('/api/labs/{lab_id}', { params: { path: { lab_id: lab } } })
    if (!data) throw new Error(described(error))
    return data
  },
  async save(lab, { of, id }, text, version) {
    const params = { path: { lab_id: lab, part_id: id } }
    const { data, error, response } =
      of === 'worker'
        ? await api.PUT('/api/labs/{lab_id}/workers/{part_id}', { params, body: { draft: text, draft_version: version } })
        : await api.PUT('/api/labs/{lab_id}/inputs/{part_id}', { params, body: { text, version } })
    if (data) return data.version
    if (response.status === MOVED) return null
    throw new Error(described(error))
  },
  async apply(lab, { id }, version, revision) {
    const { data, error, response } = await api.POST('/api/labs/{lab_id}/workers/{part_id}/apply', {
      params: { path: { lab_id: lab, part_id: id } },
      body: { draft_version: version, worker_revision: revision },
    })
    if (data) return { text: data.code, revision: data.worker_revision, inputs: data.inputs }
    if (response.status === MOVED) return null
    if (response.status === REFUSED) return { refused: described(error) }
    throw new Error(described(error))
  },
}

async function renamed(lab: string, part: string, name: string) {
  try {
    const { data, error } = await api.PUT('/api/labs/{lab_id}/workers/{part_id}/name', {
      params: { path: { lab_id: lab, part_id: part } },
      body: { name },
    })
    return data ?? { refused: described(error) }
  } catch (failure) {
    return { refused: whyFailed(failure) }
  }
}

const textsOf = (parts: ReadonlyMap<string, Edited>, of: Edited['part']['of']) =>
  Object.fromEntries([...parts.values()].filter(({ part }) => part.of === of).map(({ part, text }) => [part.id, text]))

const codesOf = (parts: ReadonlyMap<string, Edited>) =>
  Object.fromEntries([...parts.values()].flatMap(({ part, applied }) => (applied ? [[part.id, applied.text]] : [])))

// any system on its canvas, over its answer and beside the part selected on
// it: `web-app/pages/lab/README.md`
export function Workspace({ lab, asked, opened, checked }: { lab: Lab; asked: Asked | null; opened: Answered | null; checked: LabCheck | null }) {
  const [naming] = useState(() => new Names(lab, (part, name) => renamed(lab.id, part, name)))
  const names = useSyncExternalStore(naming.subscribe, naming.snapshot)
  const [wires] = useState(() => new Wires(lab))
  useEffect(() => wires.start(), [wires])
  const wired = useSyncExternalStore(wires.subscribe, wires.snapshot)
  const { places, move, gain, rereading } = usePlaces(lab)
  const [history] = useState(() => new History())
  function arrange(name: string, moves: Moves, run?: string) {
    const before = standing(places, moves)
    if (!before) return
    move(moves)
    history.did({ name, undo: () => move(before), redo: () => move(moves) }, run)
  }
  // why the latest change of a connection or of the parts was not made
  const [unwired, setUnwired] = useState<string | null>(null)
  function rewire(made: SourceChange[], refused?: () => void) {
    setUnwired(null)
    void wires.change(made).then((why) => {
      if (why === null) return
      setUnwired(why)
      refused?.()
      void edits.refresh()
    })
  }
  // the changes in the history, whose inputs are renamed with the code's
  const made = useRef<{ changes: SourceChange[]; adds?: Adds }[]>([])
  const editors = useRef(new Map<string, EditorHandle>())
  const draftOf = (id: string) => edits.snapshot().get(keyOf({ of: 'worker', id }))!
  const takenOf = (id: string) => [
    ...draftOf(id).applied!.inputs.map((input) => input.name),
    ...wires.snapshot().connections.flatMap(({ worker, input }) => (worker === id ? [input] : [])),
  ]
  const adding: Adding = (id, source) => {
    const { text, conflict } = draftOf(id)
    if (conflict) return { why: LAB_WORDS.pull.undecided }
    return withParameter(text, naming.snapshot()[source], takenOf(id)) ?? { why: LAB_WORDS.pull.broken }
  }
  // `moves` go with the change, as those of a function dropped on a connection
  function connect(name: string, changes: SourceChange[], { adds, moves }: { adds?: Adds; moves?: Moves } = {}) {
    const done = { changes, adds }
    const before = moves && standing(places, moves)
    const refused = () => {
      history.drop(change)
      if (before) move(before)
    }
    const change: Change = {
      name,
      ends: true,
      undo() {
        followed.current()
        const back = reversed(done.changes)
        if (!wires.fits(back)) return gone()
        rewire(back, () => history.drop(change))
        if (before) move(before)
        if (!done.adds) return
        const { worker, input } = done.adds
        const { text, applied } = draftOf(worker)
        // applied, it is a part of the code as any other
        if (applied!.inputs.some((each) => each.name === input)) return
        const edits = withoutParameter(text, input)
        if (edits) editors.current.get(worker)?.edit(edits)
      },
      redo() {
        followed.current()
        if (!wires.fits(done.changes)) return gone()
        if (done.adds && !add(done.adds)) return false
        rewire(done.changes, refused)
        if (moves) move(moves)
      },
    }
    const gone = () => {
      setUnwired(LAB_WORDS.rewired)
      return false as const
    }
    if (adds) {
      const at = add(adds)
      if (!at) return
      select({ of: 'worker', id: adds.worker })
      editors.current.get(adds.worker)?.select(at.from, at.to)
    }
    rewire(changes, refused)
    if (moves) move(moves)
    made.current.push(done)
    history.did(change)
  }
  // gives the draft the parameter, where it has none of that name
  function add({ worker, input }: Adds): { from: number; to: number } | null {
    const { text, conflict } = draftOf(worker)
    if (parametersOf(text)?.includes(input)) return { from: 0, to: 0 }
    const given = conflict ? null : withParameter(text, input, null)
    if (!given) {
      setUnwired(LAB_WORDS.pull[conflict ? 'undecided' : 'broken'])
      return null
    }
    editors.current.get(worker)?.edit(given.edits)
    return { from: given.at, to: given.at + input.length }
  }
  // the function whose name is being edited, and why a rename asked for
  // outside its field failed
  const [named, setNamed] = useState<string | null>(null)
  const [unnamed, setUnnamed] = useState<string | null>(null)
  async function rename(id: string, name: string) {
    const before = naming.snapshot()[id]
    const why = await naming.rename(id, name)
    if (why !== null) return why
    setUnnamed(null)
    const after = naming.snapshot()[id]
    const taken = (why: string | null) => {
      setUnnamed(why)
      return why === null
    }
    // of a function another device removed, never
    const to = (name: string) => () => edits.snapshot().has(keyOf({ of: 'worker', id })) && naming.rename(id, name).then(taken)
    if (after !== before) history.did({ name: 'rename', undo: to(before), redo: to(after) })
    return null
  }
  // whether the account changed the lab's parts. A connection lost on the way is
  // asked once more, since the account does nothing twice
  async function reshape(ask: () => Promise<{ data?: Lab; error?: unknown; response: Response }>, moved?: () => void) {
    let why: string | null = null
    setUnwired(null)
    let hear: ReturnType<typeof edits.rereading>
    await wires.apart(async () => {
      hear = edits.rereading()
      try {
        const { data, error, response } = await ask().catch(ask)
        if (data) return data
        if (response.status === MOVED) moved?.()
        why = described(error)
      } catch (failure) {
        why = whyFailed(failure)
      }
      return null
    }, (read) => {
      gain(read.places)
      naming.gain(read)
      hear(read)
    })
    if (why !== null) {
      setUnwired(why)
      void edits.refresh()
    }
    return why === null
  }
  // inserts it into `line`, where that is given
  async function place(at: Point, source: string | null, line?: Line) {
    const id = crypto.randomUUID()
    const path = { lab_id: lab.id }
    // recorded, so its input is renamed with the code's
    const done = { changes: line ? [takesOver(line, id)] : [] }
    const body = { id, place: at, source: line?.source ?? source, changes: bodyOf(done.changes) }
    if (!(await reshape(() => api.POST('/api/labs/{lab_id}/workers', { params: { path }, body })))) return
    edit(id)
    const { leave, back } = removal([id], done)
    made.current.push(done)
    const change: Change = {
      name: line ? 'insert' : 'place',
      ends: body.source !== null,
      // of a connection another device changed since, never
      undo: () => leave(() => history.drop(change)),
      redo: () => back(() => history.drop(change)),
    }
    history.did(change)
  }
  // `changes` insert one alone into a connection
  async function copy(copies: Copy[], changes: SourceChange[]) {
    followed.current()
    // the account copies the drafts it holds
    for (const { of } of copies) {
      await edits.settled({ of: 'worker', id: of })
      const held = edits.snapshot().get(keyOf({ of: 'worker', id: of }))
      const why = held?.conflict ? LAB_WORDS.conflict.choose(names[of]) : held && held.text !== held.saved.text ? edits.failed : null
      if (why !== null) return setUnwired(why)
    }
    // the copy's own input is one of its connections, which come back with it
    const done = { changes: changes.slice(0, 1) }
    const params = { path: { lab_id: lab.id } }
    if (!(await reshape(() => api.POST('/api/labs/{lab_id}/workers/copy', { params, body: { copies, changes: bodyOf(changes) } })))) return
    const ids = copies.map(({ id }) => id)
    if (ids.length === 1) edit(ids[0])
    const { leave, back } = removal(ids, done)
    made.current.push(done)
    const change: Change = {
      name: 'copy',
      ends: changes.length > 0 || connected(ids),
      undo: () => leave(() => history.drop(change)),
      redo: () => back(() => history.drop(change)),
    }
    history.did(change)
  }
  // takes these functions off the lab, and brings them back as they were. The
  // changes `done` inserted them with are undone and done again
  function removal(ids: string[], done: { changes: SourceChange[] } = { changes: [] }) {
    const path = { lab_id: lab.id }
    let had = linesOf(wires.snapshot(), ids)
    return {
      async leave(moved?: () => void) {
        followed.current()
        for (const id of ids) await edits.settled({ of: 'worker', id })
        return reshape(() => {
          // gone already where an earlier try was stored
          if (ids.every((id) => edits.snapshot().has(keyOf({ of: 'worker', id })))) had = linesOf(wires.snapshot(), ids)
          return api.POST('/api/labs/{lab_id}/workers/remove', {
            params: { path },
            body: { workers: ids, changes: bodyOf(reversed(done.changes)) },
          })
        }, moved)
      },
      back: (moved?: () => void) => {
        followed.current()
        return reshape(
          () => api.POST('/api/labs/{lab_id}/workers/restore', { params: { path }, body: { workers: ids, ...had, changes: bodyOf(done.changes) } }),
          moved,
        )
      },
    }
  }
  function connected(ids: string[]) {
    const { connections, answer } = linesOf(wires.snapshot(), ids)
    return connections.length > 0 || answer !== null
  }
  // the functions being removed, which a second press leaves alone
  const leaving = useRef(new Set<string>())
  async function remove(asked: string[]) {
    if (asked.length === 0) return setUnwired(LAB_WORDS.fixed)
    const ids = asked.filter((id) => !leaving.current.has(id))
    if (ids.length === 0) return
    const { leave, back } = removal(ids)
    const ends = connected(ids)
    ids.forEach((id) => leaving.current.add(id))
    if (await leave()) history.did({ name: 'remove', ends, undo: () => back(), redo: () => leave() })
    ids.forEach((id) => leaving.current.delete(id))
  }
  const [edits] = useState(
    () =>
      new Edits(lab, {
        ...ACCOUNT,
        async read(id) {
          for (;;) {
            const before = wires.reshaped
            const [hearPlaces, hearNames, hearWires] = [rereading(), naming.rereading(), wires.rereading()]
            const read = await ACCOUNT.read(id)
            if (before !== wires.reshaped) continue
            hearPlaces(read.places)
            hearNames(read)
            hearWires(read)
            return read
          }
        },
      }),
  )
  useEffect(() => edits.start(), [edits])
  const parts = useSyncExternalStore(edits.subscribe, edits.snapshot)
  const draft = useMemo<Draft>(() => ({ workers: textsOf(parts, 'worker'), inputs: textsOf(parts, 'input') }), [parts])
  // the canvas shows what a request would run
  const codes = useMemo(() => codesOf(parts), [parts])
  // a text, so code that changes no tier moves nothing
  const calling = useMemo(
    () => JSON.stringify(Object.fromEntries(Object.entries(codes).map(([id, code]) => [id, tiersOf(code)]))),
    [codes],
  )
  const tiers = useMemo<Record<string, Tier[]>>(() => JSON.parse(calling), [calling])
  const taking = useMemo(
    () => JSON.stringify(Object.fromEntries([...parts.values()].flatMap(({ part, applied }) => (applied ? [[part.id, applied.inputs]] : [])))),
    [parts],
  )
  const takes = useMemo<Takes>(() => JSON.parse(taking), [taking])
  const drafted = useMemo<Drafted>(
    () => Object.fromEntries(Object.entries(draft.workers).map(([id, text]) => [id, parametersOf(text)])),
    [draft],
  )
  const [seen, setSeen] = useState<Seen>({})
  const known = useMemo(() => seenNow(seen, wired, takes, drafted), [seen, wired, takes, drafted])
  if (known !== seen) setSeen(known)
  const waiting = useMemo(() => JSON.stringify(waitsOf(wired, takes, drafted, known)), [wired, takes, drafted, known])
  // the last move refused, which another try would ask for without end
  const unmoved = useRef('')
  // moves each renamed input's connection, in the history too
  function carry(renamed: Renamed[]) {
    const moves = following(wires.snapshot(), renamed)
    const key = JSON.stringify(moves)
    if (moves.length === 0 || key === unmoved.current) return
    const rename = (each: { worker: string | null; input: string | null }, back: boolean) => {
      const found = renamed.find(({ worker, from, to }) => each.worker === worker && each.input === (back ? to : from))
      if (found) each.input = back ? found.from : found.to
    }
    const recorded = (back: boolean) =>
      made.current.forEach(({ changes, adds }) => [...changes, ...(adds ? [adds] : [])].forEach((each) => rename(each, back)))
    recorded(false)
    rewire(moves, () => {
      unmoved.current = key
      recorded(true)
    })
  }
  // saves the new names of the inputs a connection waits for
  const follow = () => carry(draftRenames(JSON.parse(waiting)))
  const followed = useRef(follow)
  useEffect(() => void (followed.current = follow))
  const lagging = useMemo(() => JSON.stringify(draftRenames(JSON.parse(waiting))), [waiting])
  useEffect(() => {
    if (lagging === '[]') return
    const timer = setTimeout(() => followed.current(), REST)
    return () => clearTimeout(timer)
  }, [lagging])
  useEffect(() => {
    const hidden = () => void (document.visibilityState === 'hidden' && followed.current())
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      followed.current()
    }
  }, [])
  // as texts, so a move or a letter typed lays nothing out again
  const present = JSON.stringify(presentIn(lab, Object.keys(takes), places.parts, names))
  const untouched = JSON.stringify(untouchedIn(parts.values(), wired))
  const system = useMemo(() => {
    const { inputs, workers }: ReturnType<typeof presentIn> = JSON.parse(present)
    const stands = (id: string) => inputs.includes(id) || workers.includes(id)
    return {
      inputs,
      workers: Object.fromEntries(workers.map((id) => [id, ''])),
      connections: wired.connections.filter(({ source, worker }) => stands(source) && stands(worker)),
      output: wired.output !== null && stands(wired.output) ? wired.output : null,
      names,
      takes,
      waits: JSON.parse(waiting),
      untouched: JSON.parse(untouched),
    }
  }, [present, wired, names, takes, waiting, untouched])
  const conflicts = edits.conflicts()
  const [chosen, setPart] = useState<Part | null>(null)
  // none once its function is removed
  const part = chosen && (chosen.of === 'answer' || parts.has(keyOf({ ...chosen, of: chosen.of === 'output' ? 'worker' : chosen.of }))) ? chosen : null
  // the pane a phone shows
  const [show, setShow] = useState({ name: LAB_WORDS.system as string, at: 0 })
  const heading = useRef<HTMLHeadingElement>(null)
  const press = useRef<HTMLButtonElement>(null)
  const [latest, setLatest] = useState(opened)
  // a send whose answer was lost. Sent again unchanged, it keeps its id, so the
  // engine answers from the record where the first one ran
  const lost = useRef<{ id: string; versions: string } | null>(null)
  const [check, setCheck] = useState(checked)
  const checking = check?.state === 'running' ? check.id : null
  // the case open in the report until another check starts. The page draws it
  // until another request does
  const [opening, setOpening] = useState<{ request: Answered; over?: string; check?: string } | null>(null)
  const row = opening?.check === check?.id ? (opening?.request ?? null) : null
  const rowAt = caseOf(check, row)
  const openCase = opening?.over === latest?.id ? row : null
  // the request the page draws
  const shown = openCase ?? latest
  const shownCase = useMemo(() => caseOf(check, shown), [check, shown])
  const wanted = useRef('')
  // the part last closed, which a send still applies
  const behind = useRef<Part | null>(null)
  const [unread, setUnread] = useState<string | null>(null)
  const reportHeading = useRef<HTMLHeadingElement>(null)
  // an edit that would end the running check, until the user answers
  const [ending, setEnding] = useState<(() => void) | null>(null)
  const asks = (edit: () => void) => (checking === null ? edit() : setEnding(() => edit))
  useEffect(() => history.guard(asks))
  const [refused, setRefused] = useState<string | null>(null)
  // why a draft was not applied, by its function's id, while the draft stands
  const [unapplied, setUnapplied] = useState<Record<string, { why: string; text: string }>>({})
  const [applying, setApplying] = useState<ReadonlySet<string>>(new Set())
  const [unreadable, setUnreadable] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  // read at once, where state waits for a render: the key can repeat
  const busy = useRef(false)
  const [sent, setSent] = useState(0)
  const acted = useRef(false)

  const inputs = useMemo(() => inputsOf(lab, draft), [lab, draft])

  const hear = useCallback((read: LabRequest) => setLatest((held) => newer(held, heard(read))), [])
  const hearCheck = useCallback((read: LabCheck) => setCheck((held) => newerCheck(held, read)), [])
  // the latest request and check, which another device may have started. Answers
  // whether either runs
  const reread = useCallback(async () => {
    const asked = { params: { path: { lab_id: lab.id } } }
    try {
      const [{ data: verdict }, { data }] = await Promise.all([
        api.GET('/api/labs/{lab_id}/checks/latest', asked),
        api.GET('/api/labs/{lab_id}/requests/latest', asked),
      ])
      if (verdict) hearCheck(verdict)
      if (data) hear(data)
      return data?.state === 'running' || verdict?.state === 'running'
    } catch {
      return false // the values shown stay
    }
  }, [lab, hear, hearCheck])
  useEffect(() => watch(lab.id, { latest: hear, check: hearCheck }, reread), [lab, hear, hearCheck, reread])
  const running = latest?.state === 'running' ? latest.id : null
  const [cancelling, setCancelling] = useState(false)
  // the request or the check the lab is at work on
  const working = checking ?? running
  // the one this page pressed Fast-forward for
  const [hurried, setHurried] = useState<string | null>(null)

  // a busy press is disabled, and a phone hides the editor a send came from:
  // either leaves the keyboard nowhere
  useEffect(() => {
    if (acted.current && !sending && !cancelling && document.activeElement?.matches('body, :disabled')) press.current?.focus()
  }, [sending, cancelling, working])

  // rendered at once, since what takes the focus next has to be on screen
  const turnTo = (name: string, change = () => {}) =>
    flushSync(() => {
      change()
      setShow(({ at }) => ({ name, at: at + 1 }))
    })

  function select(next: Part | null) {
    setNamed(null)
    if (!next) return close()
    behind.current = null
    turnTo(LAB_WORDS.panel, () => setPart(next))
    heading.current?.focus()
  }

  function close() {
    if (part) behind.current = part
    setPart(null)
  }

  async function readCase(at: number) {
    const id = check!.cases[at].request_id
    const closes = row?.id === id
    wanted.current = closes ? '' : id
    setUnread(null)
    if (closes) return setOpening(null)
    const opened = { over: latest?.id, check: check!.id }
    try {
      const { data, error } = await api.GET('/api/labs/{lab_id}/requests/{request_id}', {
        params: { path: { lab_id: lab.id, request_id: id } },
      })
      // another case was pressed meanwhile
      if (wanted.current !== id) return
      if (!data) return setUnread(described(error))
      flushSync(() => setOpening({ request: heard(data), ...opened }))
      // the case that closed above it moved the row
      void document.getElementById(caseRow(at))?.scrollIntoView({ block: 'nearest' })
    } catch (failure) {
      if (wanted.current === id) setUnread(whyFailed(failure))
    }
  }

  // the check's report, in place of the open part
  function report(at?: number) {
    setNamed(null)
    turnTo(LAB_WORDS.panel, close)
    const row = at === undefined ? null : document.getElementById(caseRow(at))
    ;(row ?? reportHeading.current)?.focus()
  }

  // opens a function on its name
  function edit(id: string) {
    select({ of: 'worker', id })
    setNamed(id)
  }

  // back to the press the part was opened with
  function leave() {
    if (!part) return
    turnTo(LAB_WORDS.system)
    const opener = document.getElementById(`part-${keyOf(part)}`)
    // a value's press goes with the value, once a later request has none
    ;(opener ?? document.getElementById(`part-${keyOf({ of: 'worker', id: part.id })}`))?.focus()
  }

  // why the function's draft was not applied, or null where it was
  async function apply(of: Editable): Promise<string | null> {
    setApplying((held) => new Set(held).add(of.id))
    setUnapplied((held) => Object.fromEntries(Object.entries(held).filter(([id]) => id !== of.id)))
    followed.current()
    const before = draftOf(of.id).applied!.inputs.map(({ name }) => name)
    const done = await edits.apply(of)
    if (done.ended === 'applied') {
      const after = draftOf(of.id).applied!.inputs.map(({ name }) => name)
      carry(appliedRenames(wires.snapshot(), of.id, before, after))
    }
    flushSync(() => setApplying((held) => new Set([...held].filter((id) => id !== of.id))))
    if (done.ended === 'applied') return null
    const why = 'why' in done ? done.why : done.ended === 'moved' ? LAB_WORDS.reapply : LAB_WORDS.conflict.says(names[of.id])
    // a conflict shows both versions, which say it already
    if (done.ended !== 'conflict') {
      const text = done.ended === 'refused' ? done.text : (edits.snapshot().get(keyOf(of))?.text ?? '')
      setUnapplied((held) => ({ ...held, [of.id]: { why, text } }))
    }
    return why
  }

  // puts the case's inputs in the lab, and sends it
  function sendCase(given: Answered['inputs']) {
    if (busy.current || working !== null) return
    const changed = retyped(lab, textsOf(edits.snapshot(), 'input'), given)
    // leaves an input typed in since, and is dropped once none is left
    const swap = (from: 'before' | 'after', to: 'before' | 'after') => () => {
      const held = changed.filter((each) => edits.snapshot().get(keyOf({ of: 'input', id: each.id }))?.text === each[from])
      if (held.length === 0) return false
      for (const each of held) edits.edit({ of: 'input', id: each.id }, each[to])
    }
    const put = swap('before', 'after')
    if (put() !== false) history.did({ name: 'inputs', undo: swap('after', 'before'), redo: put })
    void send('requests')
  }

  // a request, or a check of the system
  async function send(to: 'requests' | 'checks') {
    if (busy.current || working !== null) return
    // a check sends the inputs of its cases. Read anew: a case sent again has
    // just replaced them
    const { unreadable } = inputsOf(lab, { workers: {}, inputs: textsOf(edits.snapshot(), 'input') })
    if (to === 'requests') setUnreadable(unreadable)
    if (to === 'requests' && unreadable.length > 0) {
      select({ of: 'input', id: unreadable[0] })
      document.getElementById(`input-${unreadable[0]}`)?.focus()
      return
    }
    busy.current = acted.current = true
    setSent(sent + 1)
    setSending(true)
    setRefused(null)
    setUnnamed(null)
    setUnwired(null)
    turnTo(LAB_WORDS.system)
    try {
      // the engine runs the lab the account holds: its inputs, and the code
      // that was applied
      await edits.flush()
      const last = part ?? behind.current
      const open = last && edits.snapshot().get(keyOf(last))
      const runs = [...edits.snapshot().values()].filter((each) => each.part.of === 'input' || each === open)
      const conflict = runs.find((each) => each.conflict)
      if (conflict) return select(conflict.part)
      if (edits.failed !== null && runs.some(({ text, saved }) => text !== saved.text)) return setRefused(edits.failed)
      if (open?.applied && open.text !== open.applied.text) {
        const why = await apply(open.part)
        if (why !== null) return setRefused(why)
      }
      await naming.settled()
      const unsaved = await wires.settled()
      if (unsaved !== null) {
        setUnwired(null)
        return setRefused(unsaved)
      }
      const shown = edits.versions()
      // a removed function keeps its name here
      const named = Object.entries(naming.snapshot()).filter(([id]) => id in shown.workers || id in shown.inputs)
      const versions = { ...shown, names: Object.fromEntries(named), ...wires.snapshot() }
      const asked = JSON.stringify([to, versions])
      const id = lost.current?.versions === asked ? lost.current.id : crypto.randomUUID()
      lost.current = { id, versions: asked }
      const body = { params: { path: { lab_id: lab.id } }, body: { client_id: id, versions } }
      const { heard, error, response } = await (to === 'checks'
        ? api.POST('/api/labs/{lab_id}/checks', body).then(({ data, ...rest }) => ({ ...rest, heard: data && (() => hearCheck(data)) }))
        : api.POST('/api/labs/{lab_id}/requests', body).then(({ data, ...rest }) => ({ ...rest, heard: data && (() => hear(data)) })))
      // a gateway's error can hide an answer, as a lost connection does
      if (response.status < 500) lost.current = null
      if (heard) heard()
      else if (response.status === MOVED) {
        const [works] = await Promise.all([reread(), edits.refresh()])
        // another tab's request or check, which this page now follows
        const refreshed = to === 'checks' ? LAB_WORDS.check.refreshed : LAB_WORDS.refreshed
        setRefused(works ? described(error) : refreshed)
      } else setRefused(described(error))
    } catch (failure) {
      setRefused(whyFailed(failure))
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  // whether the engine answered
  async function change(act: 'cancel' | 'fast-forward', id: string) {
    acted.current = true
    setRefused(null)
    try {
      if (id === checking) {
        const params = { path: { lab_id: lab.id, check_id: id } }
        const { data, error } = await api.POST(`/api/labs/{lab_id}/checks/{check_id}/${act}`, { params })
        if (data) hearCheck(data)
        else setRefused(described(error))
        return data !== undefined
      }
      const { data, error } = await api.POST(`/api/labs/{lab_id}/requests/{request_id}/${act}`, {
        params: { path: { lab_id: lab.id, request_id: id } },
      })
      if (data) hear(data)
      else setRefused(described(error))
      return data !== undefined
    } catch (failure) {
      setRefused(whyFailed(failure))
      return false
    }
  }

  async function cancel(id: string) {
    setCancelling(true)
    await change('cancel', id)
    setCancelling(false)
  }

  async function fastForward(id: string) {
    if (hurried === id) return
    setHurried(id)
    if (!(await change('fast-forward', id))) setHurried(null)
  }

  const edited = useMemo(
    () => editedParts(parts, inputs.values, latest, openCase !== null || sentBy(check, latest)),
    [parts, inputs, latest, check, openCase],
  )
  // why the open draft was refused, until it changes
  const refusal = part ? unapplied[part.id] : undefined
  // a request can name a function removed since
  const called = useMemo(() => ({ ...row?.system.names, ...shown?.system.names, ...names }), [row, shown, names])
  const why = part && refusal?.text === draft.workers[part.id] ? (refusal?.why ?? null) : null
  const canvas = (
    // a phone scrolls it, since an open goal leaves the diagram too little height
    <div className="flex h-full min-h-0 flex-col gap-2 max-sm:overflow-y-auto">
      <EndCheck edit={ending} onAnswer={() => setEnding(null)} />
      {asked && <Goal lab={lab.id} asked={asked} check={check} free={working === null && !sending} onCheck={() => void send('checks')} onReport={() => report()} />}
      <Diagram
        system={system}
        places={places}
        onMove={arrange}
        // a connection to an input the applied code lacks carries nothing yet
        onConnect={(name, changes, adds) => (adds ? connect(name, changes, { adds }) : asks(() => connect(name, changes)))}
        adding={adding}
        history={history}
        tiers={tiers}
        selected={part}
        onSelect={select}
        onName={edit}
        onPlace={(at, source, line) => (source !== null || line ? asks(() => void place(at, source, line)) : void place(at, source))}
        onInsert={(moves, changes) => asks(() => connect('insert', changes, { moves }))}
        onCopy={(copies, changes) => {
          if (copies.length === 0) return setUnwired(LAB_WORDS.uncopied)
          if (changes.length > 0) asks(() => void copy(copies, changes))
          else void copy(copies, changes)
        }}
        onRemove={(ids) => (connected(ids) ? asks(() => void remove(ids)) : void remove(ids))}
        edited={edited}
        workers={codes}
        inputs={openCase?.inputs ?? inputs.values}
        latest={shown}
      />
      {/* one height with and without an answer, so the system keeps its place */}
      <section
        aria-label={LAB_WORDS.answer}
        className="flex h-56 shrink-0 flex-col gap-3 overflow-auto rounded-lg bg-card p-3 sm:h-44 sm:flex-row"
      >
        <div className="flex shrink-0 items-center gap-3 sm:w-56 sm:flex-col sm:items-start">
          {working === null ? (
            <Button ref={press} busy={sending} onClick={() => void send('requests')}>
              {LAB_WORDS.send}
            </Button>
          ) : (
            <div className="flex shrink-0 gap-2">
              <Button
                ref={press}
                variant="outline"
                busy={cancelling}
                // a double press on Send lands its second here
                onClick={({ detail }) => detail < 2 && void cancel(working)}
              >
                {LAB_WORDS.cancel}
              </Button>
              <Button
                variant="outline"
                // keeps the focus, which would else move to Cancel
                aria-disabled={hurried === working}
                className="aria-disabled:opacity-50"
                onClick={() => void fastForward(working)}
              >
                {LAB_WORDS.fastForward}
              </Button>
            </div>
          )}
          <div className="text-meta text-muted-foreground">
            <p aria-live="polite">{checking !== null ? LAB_WORDS.check.working : (sending || running !== null) && LAB_WORDS.sending}</p>
            {shown && !(sending && running === null) && (
              <>
                <Elapsed latest={shown} />
                <Usage latest={shown} />
              </>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {conflicts.map(({ part: changed }) => (
            <Button key={keyOf(changed)} variant="outline" size="compact" className="self-start" onClick={() => select(changed)}>
              {LAB_WORDS.conflict.choose(names[changed.id])}
            </Button>
          ))}
          {unnamed !== null && <Refusal>{unnamed}</Refusal>}
          {unwired !== null && <Refusal>{unwired}</Refusal>}
          {refused !== null && <Refusal key={sent}>{refused}</Refusal>}
          {shown ? (
            <>
              <h2 className="text-meta font-medium">{shownCase === null ? LAB_WORDS.answer : LAB_WORDS.check.answer(shownCase + 1)}</h2>
              <Answer latest={shown} names={called} />
            </>
          ) : (
            <p className="text-meta text-muted-foreground sm:py-2">{LAB_WORDS.empty}</p>
          )}
        </div>
      </section>
    </div>
  )
  const panel = (
    <PartPanel
      lab={lab.id}
      part={part}
      names={called}
      naming={named !== null && part?.id === named}
      onNaming={(on) => setNamed(on && part ? part.id : null)}
      onRename={rename}
      onUnnamed={setUnnamed}
      heading={heading}
      editors={editors}
      parts={parts}
      statusOf={edits.status}
      onEdit={(of, text) => edits.edit(of, text)}
      onChoose={(of, mine) => edits.choose(of, mine)}
      onApply={async (of) => {
        const { text, applied } = parts.get(keyOf(of))!
        if (text === applied?.text) return
        asks(async () => {
          await apply(of)
          // the press was disabled or is gone, which leaves the keyboard nowhere
          if (document.activeElement === document.body) heading.current?.focus()
        })
      }}
      onLeave={leave}
      unreadable={unreadable}
      applying={applying}
      unapplied={why}
      latest={shown}
      reading={openCase !== null}
      back={rowAt === null ? null : { label: LAB_WORDS.check.back(rowAt + 1), onBack: () => report(rowAt) }}
      system={system}
      onConnect={(name, changes) => asks(() => connect(name, changes))}
      onCopy={(id) => {
        const at = (step: Point) => copiesAt(places, [id], step)
        const free = freeSpot(system, places, tiers, places.parts[id], { ids: [id], at })
        void copy([{ id: crypto.randomUUID(), of: id, place: free }], [])
      }}
      onRemove={(id) => {
        const go = () => {
          // the panel closes with the function
          turnTo(LAB_WORDS.system)
          document.getElementById(CANVAS)?.focus()
          void remove([id])
        }
        if (connected([id])) asks(go)
        else go()
      }}
      unwired={unwired}
      report={
        check && (
          <Report
            check={check}
            heading={reportHeading}
            open={rowAt}
            answer={row && <Answer latest={row} names={called} />}
            unread={unread}
            onOpen={(at) => void readCase(at)}
            free={working === null && !sending}
            onSend={() => row && sendCase(row.inputs)}
          />
        )
      }
    />
  )
  return (
    <WorkspacePanes
      id="lab-canvas"
      sizes={[60, 40]}
      panes={[
        { name: LAB_WORDS.system, content: canvas },
        { name: LAB_WORDS.panel, content: panel },
      ]}
      show={show}
    />
  )
}

// the simulated time since the request started
function Elapsed({ latest }: { latest: Answered }) {
  const [, tick] = useState(0)
  const running = latest.state === 'running'
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => tick((count) => count + 1), 100)
    return () => clearInterval(timer)
  }, [running])
  return <p className="tabular-nums">{LAB_WORDS.elapsed(clockOf(latest) - latest.started)}</p>
}

// the tokens of each tier the request called
const Usage = ({ latest }: { latest: Answered }) =>
  usageOf(latest).map(({ tier, tokens, whole }) => (
    <p key={tier} className="tabular-nums">
      {tokens
        ? LAB_WORDS.usage(tier, LAB_WORDS.tokens(tokens.input, tokens.output), whole)
        : LAB_WORDS.usageUnknown(tier)}
    </p>
  ))

// brought into view: the press stays in reach while the pane is scrolled away
function Refusal({ children }: { children: string }) {
  const line = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // braces: Chrome returns a promise here, which React would call as a cleanup
    void line.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <div ref={line} role="alert" className="break-words whitespace-pre-wrap">
      <ErrorLine>{children}</ErrorLine>
    </div>
  )
}
