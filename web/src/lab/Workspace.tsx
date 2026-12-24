import { LAB_WORDS } from '@climb/core'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

import { api, type Lab } from '@/api/client'
import { described } from '@/api/useLoaded'
import { WorkspacePanes } from '@/components/CodingWorkspace'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { editedParts, newer, ranCode, type Answered, type Codes } from '@/lab/answered'
import { Diagram } from '@/lab/Diagram'
import { inputsOf, type Draft } from '@/lab/draft'
import { Edits, whyFailed, type Account } from '@/lab/edits'
import { keyOf, type Part } from '@/lab/part'
import { PartPanel } from '@/lab/PartPanel'
import { Answer } from '@/lab/Readings'

const MOVED = 409
// how often a running request is read again
const EVERY = 500
const ACCOUNT: Account = {
  async read() {
    const { data, error } = await api.GET('/api/lab')
    if (!data) throw new Error(described(error))
    return data
  },
  async save(lab, { of, name }, text, version) {
    const params = { path: { lab_id: lab, name } }
    const { data, error, response } =
      of === 'worker'
        ? await api.PUT('/api/labs/{lab_id}/workers/{name}', { params, body: { code: text, version } })
        : await api.PUT('/api/labs/{lab_id}/inputs/{name}', { params, body: { text, version } })
    if (data) return data.version
    if (response.status === MOVED) return null
    throw new Error(described(error))
  },
}

// any system on its canvas, over its answer and beside the part selected on
// it: `web-app/pages/lab/README.md`
export function Workspace({ lab, opened, starter }: { lab: Lab; opened: Answered | null; starter: Codes }) {
  const system = useMemo(
    () => ({
      inputs: lab.inputs.map(({ name }) => name),
      workers: Object.fromEntries(lab.workers.map(({ name, code }) => [name, code])),
      connections: lab.connections,
      output: lab.output,
    }),
    [lab],
  )
  const [edits] = useState(() => new Edits(lab, ACCOUNT))
  useEffect(() => edits.start(), [edits])
  const parts = useSyncExternalStore(edits.subscribe, edits.snapshot)
  const draft = useMemo<Draft>(() => {
    const texts = (of: string) =>
      Object.fromEntries([...parts.values()].filter(({ part }) => part.of === of).map(({ part, text }) => [part.name, text]))
    return { workers: texts('worker'), inputs: texts('input') }
  }, [parts])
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
  const [refused, setRefused] = useState<string | null>(null)
  const [unreadable, setUnreadable] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  // read at once, where state waits for a render: the key can repeat
  const busy = useRef(false)
  const [sent, setSent] = useState(0)

  const inputs = useMemo(() => inputsOf(lab, draft), [lab, draft])

  // the latest request, which another device may have sent
  const reread = useCallback(async () => {
    try {
      const { data } = await api.GET('/api/labs/{lab_id}/requests/latest', {
        params: { path: { lab_id: lab.id } },
      })
      if (data) setLatest((held) => newer(held, data))
      return data
    } catch {
      return undefined // the values shown stay
    }
  }, [lab])
  const running = latest?.state === 'running' ? latest.id : null
  const working = sending || running !== null
  useEffect(() => {
    if (running === null) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let left = false
    const again = () => {
      timer = setTimeout(() => void reread().then(() => left || again()), EVERY)
    }
    again()
    return () => {
      left = true
      clearTimeout(timer)
    }
  }, [running, reread])
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState === 'visible') void reread()
    }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [reread])

  // a busy press is disabled, and a phone hides the editor a send came from:
  // either leaves the keyboard nowhere
  useEffect(() => {
    if (sent > 0 && !working && document.activeElement === document.body) press.current?.focus()
  }, [sent, working])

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
    ;(opener ?? document.getElementById(`part-${keyOf({ of: 'worker', name: part.name })}`))?.focus()
  }

  async function send() {
    if (busy.current || running !== null) return
    setUnreadable(inputs.unreadable)
    if (inputs.unreadable.length > 0) {
      select({ of: 'input', name: inputs.unreadable[0] })
      document.getElementById(`input-${inputs.unreadable[0]}`)?.focus()
      return
    }
    busy.current = true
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
      const asked = JSON.stringify(versions)
      const id = lost.current?.versions === asked ? lost.current.id : crypto.randomUUID()
      lost.current = { id, versions: asked }
      const { data, error, response } = await api.POST('/api/labs/{lab_id}/requests', {
        params: { path: { lab_id: lab.id } },
        body: { client_id: id, versions },
      })
      // a gateway's error can hide an answer, as a lost connection does
      if (response.status < 500) lost.current = null
      if (data) setLatest((held) => newer(held, data))
      else if (response.status === MOVED) {
        const [now] = await Promise.all([reread(), edits.refresh()])
        // another tab's request, which this page now follows
        setRefused(now?.state === 'running' ? described(error) : LAB_WORDS.refreshed)
      } else setRefused(described(error))
    } catch (failure) {
      setRefused(whyFailed(failure))
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  const edited = useMemo(
    () => editedParts(parts, inputs.values, latest, starter),
    [parts, inputs, latest, starter],
  )
  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <Diagram
        system={system}
        selected={part}
        onSelect={select}
        edited={edited}
        workers={draft.workers}
        inputs={inputs.values}
        latest={latest}
      />
      {/* one height with and without an answer, so the system keeps its place */}
      <section
        aria-label={LAB_WORDS.answer}
        className="flex h-56 shrink-0 flex-col gap-3 overflow-auto rounded-lg bg-card p-3 sm:h-44 sm:flex-row"
      >
        <div className="flex shrink-0 items-center gap-3 sm:w-44 sm:flex-col sm:items-start">
          <Button ref={press} busy={working} onClick={() => void send()}>
            {LAB_WORDS.send}
          </Button>
          <span aria-live="polite" className="text-meta text-muted-foreground">
            {working && LAB_WORDS.sending}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {conflicts.map(({ part: changed }) => (
            <Button key={keyOf(changed)} variant="outline" size="compact" className="self-start" onClick={() => select(changed)}>
              {LAB_WORDS.conflict.choose(changed.name)}
            </Button>
          ))}
          {refused !== null && <Refusal key={sent}>{refused}</Refusal>}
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
      part={part}
      heading={heading}
      parts={parts}
      statusOf={edits.status}
      onEdit={(of, text) => edits.edit(of, text)}
      onChoose={(of, mine) => edits.choose(of, mine)}
      onSend={() => void send()}
      onLeave={leave}
      unreadable={unreadable}
      edited={edited}
      latest={latest}
      codeActions={
        part?.of === 'worker' && {
          lab: lab.id,
          ran: ranCode(part.name, latest, starter),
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
