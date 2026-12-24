import { LAB_WORDS } from '@climb/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { api, type LabStarter } from '@/api/client'
import { described } from '@/api/useLoaded'
import { WorkspacePanes } from '@/components/CodingWorkspace'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { marksOf, type Answered } from '@/lab/compare'
import { Diagram } from '@/lab/Diagram'
import { inputsOf, keep, keptOf, type Draft } from '@/lab/draft'
import { keyOf, type Part } from '@/lab/part'
import { PartPanel } from '@/lab/PartPanel'
import { Answers } from '@/lab/Readings'

// any system on its canvas, over its answers and beside the part selected on
// it: `web-app/pages/lab/README.md`
export function Workspace({ starter }: { starter: LabStarter }) {
  const { system } = starter
  const [kept] = useState(() => keptOf(starter))
  const [draft, setDraft] = useState(kept.draft)
  const [ran, setRan] = useState(kept.ran)
  useEffect(() => keep(starter, { draft, ran }), [starter, draft, ran])
  const [part, setPart] = useState<Part | null>(null)
  // the pane a phone shows
  const [show, setShow] = useState({ name: LAB_WORDS.system as string, at: 0 })
  const heading = useRef<HTMLHeadingElement>(null)
  const press = useRef<HTMLButtonElement>(null)
  const [answered, setAnswered] = useState<Answered[]>([])
  const [refused, setRefused] = useState<string | null>(null)
  const [unreadable, setUnreadable] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  // read at once, where state waits for a render: the key can repeat
  const busy = useRef(false)
  const [sent, setSent] = useState(0)

  // a busy press is disabled, and a phone hides the editor a send came from:
  // either leaves the keyboard nowhere
  useEffect(() => {
    if (sent > 0 && !sending && document.activeElement === document.body) press.current?.focus()
  }, [sent, sending])

  function edit(of: keyof Draft, name: string, text: string) {
    setDraft((before) => ({ ...before, [of]: { ...before[of], [name]: text } }))
  }

  const inputs = useMemo(() => inputsOf(starter, draft), [starter, draft])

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
    if (busy.current) return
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
    // the system as sent: the author can edit on while it works
    const asked = { ...system, workers: draft.workers }
    try {
      const { data, error } = await api.POST('/api/lab/requests', {
        body: { system: asked, inputs: inputs.values },
      })
      if (data) {
        setAnswered((before) => [
          { at: sent, system: asked, inputs: inputs.values, run: data },
          ...before.slice(0, 1),
        ])
        setRan({ workers: asked.workers, inputs: inputs.values })
      } else setRefused(described(error))
    } catch (failure) {
      setRefused(described(failure))
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  const [latest, previous] = answered
  const marks = useMemo(
    () => marksOf({ workers: draft.workers, inputs: inputs.values }, ran, latest, previous),
    [draft, inputs, ran, latest, previous],
  )
  const canvas = (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <Diagram
        system={system}
        selected={part}
        onSelect={select}
        marks={marks}
        workers={draft.workers}
        inputs={inputs.values}
        latest={latest}
      />
      {/* one height with and without an answer, so the system keeps its place */}
      <section
        aria-label={LAB_WORDS.answer}
        className="flex h-64 shrink-0 flex-col gap-3 overflow-auto rounded-lg bg-card p-3 sm:h-52 sm:flex-row"
      >
        <div className="flex shrink-0 items-center gap-3 sm:w-44 sm:flex-col sm:items-start">
          <Button ref={press} busy={sending} onClick={() => void send()}>
            {LAB_WORDS.send}
          </Button>
          <span aria-live="polite" className="text-meta text-muted-foreground">
            {sending && LAB_WORDS.sending}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {refused !== null && <Refusal key={sent}>{refused}</Refusal>}
          {latest ? (
            <>
              <h2 className="text-meta font-medium">{LAB_WORDS.answer}</h2>
              <Answers latest={latest} previous={previous} />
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
      draft={draft}
      onEdit={edit}
      onSend={() => void send()}
      onLeave={leave}
      unreadable={unreadable}
      latest={latest}
      previous={previous}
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
