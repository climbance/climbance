import { LAB_WORDS } from '@climb/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { api, type LabStarter } from '@/api/client'
import { described } from '@/api/useLoaded'
import { CodeEditor } from '@/components/CodeEditor'
import { WorkspacePanes } from '@/components/CodingWorkspace'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Tab, TabList } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import type { Answered } from '@/lab/compare'
import { draftOf, inputsOf, keepDraft, opening, type Draft } from '@/lab/draft'
import { Diagram } from '@/lab/Diagram'
import { Results } from '@/lab/Results'

// any system on its canvas, beside its workers and a request to it: `web-app/pages/lab/README.md`
export function Workspace({ starter }: { starter: LabStarter }) {
  const { system } = starter
  const names = Object.keys(system.workers)
  const [draft, setDraft] = useState(() => draftOf(starter) ?? opening(starter))
  const [open, setOpen] = useState(names[0])
  const [tab, setTab] = useState('workers')
  const press = useRef<HTMLButtonElement>(null)
  const [answered, setAnswered] = useState<Answered[]>([])
  const [refused, setRefused] = useState<string | null>(null)
  const [unreadable, setUnreadable] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  // read at once, where state waits for a render: the key can repeat
  const busy = useRef(false)
  const [sent, setSent] = useState(0)

  // a send from the editor hides it, and a busy press is disabled: either
  // leaves the keyboard nowhere
  useEffect(() => {
    if (sent > 0 && !sending && document.activeElement === document.body) press.current?.focus()
  }, [sent, sending])

  function edit(part: keyof Draft, name: string, text: string) {
    setDraft((before) => {
      const next = { ...before, [part]: { ...before[part], [name]: text } }
      keepDraft(starter, next)
      return next
    })
  }

  const inputs = useMemo(() => inputsOf(starter, draft), [starter, draft])

  async function send() {
    if (busy.current) return
    // shown at once: an unreadable input takes the focus, so it has to be on screen
    flushSync(() => {
      setUnreadable(inputs.unreadable)
      setSent((before) => before + 1)
      setTab('request')
    })
    if (inputs.unreadable.length > 0) {
      document.getElementById(`input-${inputs.unreadable[0]}`)?.focus()
      return
    }
    busy.current = true
    setSending(true)
    setRefused(null)
    // the system as sent: the author can edit on while it works
    const asked = { ...system, workers: draft.workers }
    try {
      const { data, error } = await api.POST('/api/lab/requests', {
        body: { system: asked, inputs: inputs.values },
      })
      if (data) setAnswered((before) => [{ at: sent, system: asked, run: data }, ...before.slice(0, 1)])
      else setRefused(described(error))
    } catch (failure) {
      setRefused(described(failure))
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  const workers = (
    <div className="flex h-full min-h-0 flex-col">
      <TabList
        label={LAB_WORDS.workers}
        className="h-8 shrink-0 overflow-x-auto border-b px-2 text-meta"
      >
        {names.map((name) => (
          <Tab
            key={name}
            selected={name === open}
            onSelect={() => setOpen(name)}
            controls={`worker-${name}`}
          >
            {name}
          </Tab>
        ))}
      </TabList>
      {/* each stays mounted, so a switch keeps its undo history */}
      {names.map((name) => (
        <div
          key={name}
          id={`worker-${name}`}
          role="tabpanel"
          aria-label={name}
          hidden={name !== open}
          className="min-h-0 flex-1"
        >
          <CodeEditor
            initial={() => draft.workers[name]}
            onChange={(code) => edit('workers', name, code)}
            onSubmit={() => void send()}
            autoFocus={name === names[0]}
          />
        </div>
      ))}
    </div>
  )
  const [latest, previous] = answered
  const request = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-auto p-4">
      <div className="flex flex-col gap-section">
        {system.inputs.map((name) => (
          <div key={name} className="flex flex-col gap-2">
            <Label htmlFor={`input-${name}`} className="text-meta">
              {name}
            </Label>
            <Textarea
              id={`input-${name}`}
              value={draft.inputs[name] ?? ''}
              onChange={(event) => edit('inputs', name, event.target.value)}
              aria-invalid={unreadable.includes(name) || undefined}
              aria-describedby={unreadable.includes(name) ? `unreadable-${name}` : undefined}
              className="max-h-48 font-mono text-code md:text-code"
            />
            {unreadable.includes(name) && (
              <ErrorLine id={`unreadable-${name}`}>{LAB_WORDS.notJson}</ErrorLine>
            )}
          </div>
        ))}
        {refused !== null && (
          <Refusal key={sent}>{refused}</Refusal>
        )}
        {latest ? (
          <Results latest={latest} previous={previous} />
        ) : (
          <p className="text-meta text-muted-foreground">{LAB_WORDS.empty}</p>
        )}
      </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-t px-3 py-2">
        <Button ref={press} busy={sending} onClick={() => void send()}>
          {LAB_WORDS.send}
        </Button>
        <span aria-live="polite" className="text-meta text-muted-foreground">
          {sending && LAB_WORDS.sending}
        </span>
      </div>
    </div>
  )
  const tabs = [
    { id: 'workers', label: LAB_WORDS.workers, content: workers },
    { id: 'request', label: LAB_WORDS.request, content: request },
  ]
  const panel = (
    <section
      aria-label={LAB_WORDS.panel}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card"
    >
      {/* a phone's one row of tabs holds these two */}
      <TabList label={LAB_WORDS.panel} className="h-8 shrink-0 border-b px-2 text-meta max-lg:hidden">
        {tabs.map(({ id, label }) => (
          <Tab key={id} selected={id === tab} onSelect={() => setTab(id)} controls={`panel-${id}`}>
            {label}
          </Tab>
        ))}
      </TabList>
      {tabs.map(({ id, label, content }) => (
        <div
          key={id}
          id={`panel-${id}`}
          role="tabpanel"
          aria-label={label}
          hidden={id !== tab}
          className="min-h-0 flex-1"
        >
          {content}
        </div>
      ))}
    </section>
  )
  return (
    <WorkspacePanes
      id="lab-canvas"
      sizes={[60, 40]}
      panes={[
        {
          name: LAB_WORDS.system,
          content: (
            <Diagram system={system} workers={draft.workers} inputs={inputs.values} latest={latest} />
          ),
        },
        { name: LAB_WORDS.panel, content: panel, side: { tabs, active: tab, onSelect: setTab } },
      ]}
      show={{ name: LAB_WORDS.panel, at: sent }}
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
