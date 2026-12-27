import { LAB_WORDS } from '@climb/core'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

import { api, type Lab, type LabRequest } from '@/api/client'
import { described } from '@/api/useLoaded'
import { WorkspacePanes } from '@/components/CodingWorkspace'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { clockOf, editedParts, faultsOf, heard, newer, ranCode, usageOf, type Answered, type Codes, type Refused } from '@/lab/answered'
import { Diagram } from '@/lab/Diagram'
import { inputsOf, type Draft } from '@/lab/draft'
import { Edits, whyFailed, type Account, type Edited } from '@/lab/edits'
import { History } from '@/lab/history'
import { keyOf, type Part } from '@/lab/part'
import { PartPanel } from '@/lab/PartPanel'
import { standing, usePlaces, type Moves } from '@/lab/places'
import { Answer } from '@/lab/Readings'
import { tiersOf, type Tier } from '@/lab/tiers'
import { watch } from '@/lab/watch'

const MOVED = 409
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
        ? await api.PUT('/api/labs/{lab_id}/workers/{part_id}', { params, body: { code: text, version } })
        : await api.PUT('/api/labs/{lab_id}/inputs/{part_id}', { params, body: { text, version } })
    if (data) return data.version
    if (response.status === MOVED) return null
    throw new Error(described(error))
  },
}

const textsOf = (parts: ReadonlyMap<string, Edited>, of: Edited['part']['of']) =>
  Object.fromEntries([...parts.values()].filter(({ part }) => part.of === of).map(({ part, text }) => [part.id, text]))

// any system on its canvas, over its answer and beside the part selected on
// it: `web-app/pages/lab/README.md`
export function Workspace({ lab, opened, starter }: { lab: Lab; opened: Answered | null; starter: Codes }) {
  const system = useMemo(
    () => ({
      inputs: lab.inputs.map(({ id }) => id),
      workers: Object.fromEntries(lab.workers.map(({ id, code }) => [id, code])),
      connections: lab.connections,
      output: lab.output,
      names: Object.fromEntries([...lab.inputs, ...lab.workers].map(({ id, name }) => [id, name])),
    }),
    [lab],
  )
  const { places, move, rereading } = usePlaces(lab, system)
  const [history] = useState(() => new History())
  function arrange(name: string, moves: Moves, run?: string) {
    const before = standing(places, moves)
    if (!before) return
    move(moves)
    history.did({ name, undo: () => move(before), redo: () => move(moves) }, run)
  }
  const [edits] = useState(
    () =>
      new Edits(lab, {
        ...ACCOUNT,
        async read(id) {
          const hearPlaces = rereading()
          const read = await ACCOUNT.read(id)
          hearPlaces(read.places)
          return read
        },
      }),
  )
  useEffect(() => edits.start(), [edits])
  const parts = useSyncExternalStore(edits.subscribe, edits.snapshot)
  const draft = useMemo<Draft>(() => ({ workers: textsOf(parts, 'worker'), inputs: textsOf(parts, 'input') }), [parts])
  // from the saved code alone, so every page showing the lab shows the same. A
  // text, so an edit that changes no tier moves nothing
  const calling = useMemo(
    () =>
      JSON.stringify(
        Object.fromEntries(
          [...parts.values()]
            .filter(({ part }) => part.of === 'worker')
            .map(({ part, saved, conflict }) => [part.id, tiersOf((conflict ?? saved).text)]),
        ),
      ),
    [parts],
  )
  const tiers = useMemo<Record<string, Tier[]>>(() => JSON.parse(calling), [calling])
  const conflicts = edits.conflicts()
  const [part, setPart] = useState<Part | null>(null)
  // the pane a phone shows
  const [show, setShow] = useState({ name: LAB_WORDS.system as string, at: 0 })
  const heading = useRef<HTMLHeadingElement>(null)
  const press = useRef<HTMLButtonElement>(null)
  const [latest, setLatest] = useState(opened)
  // a send whose answer was lost. Sent again unchanged, it keeps its id, so the
  // engine answers from the record where the first one ran
  const lost = useRef<{ id: string; versions: string } | null>(null)
  const [refused, setRefusal] = useState<Refused | null>(null)
  const setRefused = (text: string | null) => setRefusal(text === null ? null : { text, reasons: [], codes: {} })
  const [unreadable, setUnreadable] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  // read at once, where state waits for a render: the key can repeat
  const busy = useRef(false)
  const [sent, setSent] = useState(0)
  const acted = useRef(false)

  const inputs = useMemo(() => inputsOf(lab, draft), [lab, draft])

  const hear = useCallback((read: LabRequest) => setLatest((held) => newer(held, heard(read))), [])
  // the latest request, which another device may have sent
  const reread = useCallback(async () => {
    try {
      const { data } = await api.GET('/api/labs/{lab_id}/requests/latest', {
        params: { path: { lab_id: lab.id } },
      })
      if (data) hear(data)
      return data
    } catch {
      return undefined // the values shown stay
    }
  }, [lab, hear])
  useEffect(
    () => watch(lab.id, hear, async () => (await reread())?.state === 'running'),
    [lab, hear, reread],
  )
  const running = latest?.state === 'running' ? latest.id : null
  const [cancelling, setCancelling] = useState(false)
  // the request this page pressed Fast-forward for
  const [hurried, setHurried] = useState<string | null>(null)

  // a busy press is disabled, and a phone hides the editor a send came from:
  // either leaves the keyboard nowhere
  useEffect(() => {
    if (acted.current && !sending && !cancelling && document.activeElement === document.body) press.current?.focus()
  }, [sending, cancelling, running])

  // rendered at once, since what takes the focus next has to be on screen
  const turnTo = (name: string, change = () => {}) =>
    flushSync(() => {
      change()
      setShow(({ at }) => ({ name, at: at + 1 }))
    })

  function select(next: Part | null) {
    if (!next) return setPart(null)
    turnTo(LAB_WORDS.panel, () => setPart(next))
    heading.current?.focus()
  }

  // back to the press the part was opened with
  function leave() {
    if (!part) return
    turnTo(LAB_WORDS.system)
    const opener = document.getElementById(`part-${keyOf(part)}`)
    // a value's press goes with the value, once a later request has none
    ;(opener ?? document.getElementById(`part-${keyOf({ of: 'worker', id: part.id })}`))?.focus()
  }

  async function send() {
    if (busy.current || running !== null) return
    setUnreadable(inputs.unreadable)
    if (inputs.unreadable.length > 0) {
      select({ of: 'input', id: inputs.unreadable[0] })
      document.getElementById(`input-${inputs.unreadable[0]}`)?.focus()
      return
    }
    busy.current = acted.current = true
    setSent(sent + 1)
    setSending(true)
    setRefused(null)
    turnTo(LAB_WORDS.system)
    try {
      // the engine runs the lab the account holds
      await edits.flush()
      const [conflict] = edits.conflicts()
      if (conflict) return select(conflict.part)
      if (edits.failed !== null) return setRefused(edits.failed)
      const versions = edits.versions()
      const codes = textsOf(edits.snapshot(), 'worker')
      const asked = JSON.stringify(versions)
      const id = lost.current?.versions === asked ? lost.current.id : crypto.randomUUID()
      lost.current = { id, versions: asked }
      const { data, error, response } = await api.POST('/api/labs/{lab_id}/requests', {
        params: { path: { lab_id: lab.id } },
        body: { client_id: id, versions },
      })
      // a gateway's error can hide an answer, as a lost connection does
      if (response.status < 500) lost.current = null
      if (data) hear(data)
      else if (response.status === MOVED) {
        const [now] = await Promise.all([reread(), edits.refresh()])
        // another tab's request, which this page now follows
        setRefused(now?.state === 'running' ? described(error) : LAB_WORDS.refreshed)
      } else setRefusal({ text: described(error), reasons: (error && 'reasons' in error && error.reasons) || [], codes })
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
    () => editedParts(parts, inputs.values, latest, starter),
    [parts, inputs, latest, starter],
  )
  const faults = useMemo(() => faultsOf(refused, draft.workers), [refused, draft])
  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <Diagram
        system={system}
        places={places}
        onMove={arrange}
        history={history}
        tiers={tiers}
        selected={part}
        onSelect={select}
        edited={edited}
        faults={faults}
        workers={draft.workers}
        inputs={inputs.values}
        latest={latest}
      />
      {/* one height with and without an answer, so the system keeps its place */}
      <section
        aria-label={LAB_WORDS.answer}
        className="flex h-56 shrink-0 flex-col gap-3 overflow-auto rounded-lg bg-card p-3 sm:h-44 sm:flex-row"
      >
        <div className="flex shrink-0 items-center gap-3 sm:w-56 sm:flex-col sm:items-start">
          {running === null ? (
            <Button ref={press} busy={sending} onClick={() => void send()}>
              {LAB_WORDS.send}
            </Button>
          ) : (
            <div className="flex shrink-0 gap-2">
              <Button
                ref={press}
                variant="outline"
                busy={cancelling}
                // a double press on Send lands its second here
                onClick={({ detail }) => detail < 2 && void cancel(running)}
              >
                {LAB_WORDS.cancel}
              </Button>
              <Button
                variant="outline"
                // keeps the focus, which would else move to Cancel
                aria-disabled={hurried === running}
                className="aria-disabled:opacity-50"
                onClick={() => void fastForward(running)}
              >
                {LAB_WORDS.fastForward}
              </Button>
            </div>
          )}
          <div className="text-meta text-muted-foreground">
            <p aria-live="polite">{(sending || running !== null) && LAB_WORDS.sending}</p>
            {latest && !(sending && running === null) && (
              <>
                <Elapsed latest={latest} />
                <Usage latest={latest} />
              </>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {conflicts.map(({ part: changed }) => (
            <Button key={keyOf(changed)} variant="outline" size="compact" className="self-start" onClick={() => select(changed)}>
              {LAB_WORDS.conflict.choose(system.names[changed.id])}
            </Button>
          ))}
          {refused !== null && <Refusal key={sent}>{refused.text}</Refusal>}
          {latest ? (
            <>
              <h2 className="text-meta font-medium">{LAB_WORDS.answer}</h2>
              <Answer latest={latest} />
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
      names={system.names}
      heading={heading}
      parts={parts}
      statusOf={edits.status}
      onEdit={(of, text) => edits.edit(of, text)}
      onChoose={(of, mine) => edits.choose(of, mine)}
      onSend={() => void send()}
      onLeave={leave}
      unreadable={unreadable}
      edited={edited}
      faults={faults}
      latest={latest}
      codeActions={
        part?.of === 'worker' && {
          ran: ranCode(part.id, latest, starter),
        }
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
