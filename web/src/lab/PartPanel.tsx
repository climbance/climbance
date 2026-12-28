import { LAB_WORDS } from '@climb/core'
import { ChevronLeft, Copy, Trash2 } from 'lucide-react'
import type { KeyboardEvent, ReactNode, RefObject } from 'react'

import { CodeEditor, type EditorHandle } from '@/components/CodeEditor'
import { ErrorLine } from '@/components/ErrorLine'
import { PythonCode } from '@/components/PythonCode'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Answered } from '@/lab/answered'
import type { Editable, Edited } from '@/lab/edits'
import { CodeActions } from '@/lab/CodeActions'
import type { Drawn } from '@/lab/layout'
import { callMarks } from '@/lab/marks'
import type { Naming } from '@/lab/names'
import { keyOf, type Part } from '@/lab/part'
import { PartName } from '@/lab/PartName'
import { Answer, Output, Readings } from '@/lab/Readings'
import { Sources, type OnConnect } from '@/lab/Sources'
import { Value } from '@/lab/Value'

// the part selected on the canvas: `web-app/pages/lab/README.md`
export function PartPanel({
  lab,
  part,
  names,
  naming,
  onNaming,
  onRename,
  onUnnamed,
  heading,
  editors,
  parts,
  statusOf,
  onEdit,
  onChoose,
  onApply,
  onLeave,
  unreadable,
  applying,
  unapplied,
  latest,
  reading,
  back,
  report,
  system,
  onConnect,
  onCopy,
  onRemove,
  unwired,
}: {
  lab: string
  part: Part | null
  // what each part is called, by its id
  names: Naming
  // whether the function's name is being edited
  naming: boolean
  onNaming: (on: boolean) => void
  // why the function was not renamed, or null where it was
  onRename: (id: string, name: string) => Promise<string | null>
  // told of a rename refused after its field was left
  onUnnamed: (why: string) => void
  // takes the focus as a part opens
  heading: RefObject<HTMLHeadingElement | null>
  // each function's editor, by its id
  editors: RefObject<Map<string, EditorHandle>>
  // what the author edits, by a part's key
  parts: ReadonlyMap<string, Edited>
  statusOf: (part: Edited) => 'saved' | 'saving' | 'unsaved' | null
  onEdit: (part: Editable, text: string) => void
  // keeps the author's version of a part, or takes the saved one
  onChoose: (part: Editable, mine: boolean) => void
  onApply: (part: Editable) => void
  onLeave: () => void
  unreadable: string[]
  // the functions whose draft is being applied, by id
  applying: ReadonlySet<string>
  // why the open function's draft was refused
  unapplied: string | null
  latest: Answered | null
  // the page draws the open case, whose inputs are read and not edited
  reading: boolean
  // from the part to the case open in the report
  back: { label: string; onBack: () => void } | null
  // the latest check, shown while no part is open
  report: ReactNode
  // the lab's functions and connections, as the canvas shows them
  system: Drawn
  onConnect: OnConnect
  onCopy: (id: string) => void
  onRemove: (id: string) => void
  // why the latest change of a connection or of the parts was not made
  unwired: string | null
}) {
  const held = part ? parts.get(keyOf(part)) : undefined
  const given = reading && part?.of === 'input'
  const status = held && !given && statusOf(held)
  const wrong = !given && part?.of === 'input' && unreadable.includes(part.id)
  return (
    <section
      aria-label={LAB_WORDS.panel}
      onKeyDown={(event) => {
        // the editor takes an Escape of its own, as to close its completions
        if (event.key === 'Escape' && !event.defaultPrevented && part) onLeave()
        // also where nothing is left to apply: the browser would save the page
        if (held && part?.of === 'worker' && savesBy(event)) {
          event.preventDefault()
          if (!event.repeat) onApply(held.part)
        }
      }}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card"
    >
      {part && back && (
        <Button variant="ghost" className="shrink-0 justify-start border-b-border px-2" onClick={back.onBack}>
          <ChevronLeft />
          {back.label}
        </Button>
      )}
      {/* a phone gives a function's presses a row of their own, so its name reads whole */}
      {part ? (
        <div className="flex shrink-0 flex-wrap items-center justify-end border-b text-meta">
          <PartName
            key={keyOf(part)}
            title={LAB_WORDS.part[part.of](names[part.id])}
            heading={heading}
            name={part.of === 'worker' ? names[part.id] : null}
            naming={naming}
            onNaming={onNaming}
            onRename={(name) => onRename(part.id, name)}
            onLost={onUnnamed}
          />
          {held?.applied && !held.conflict && (
            <CodeActions
              key={part.id}
              applied={held.applied.text}
              applying={applying.has(part.id)}
              onApply={() => onApply(held.part)}
              lab={lab}
              worker={part.id}
              text={held.text}
              onReplace={(code) => editors.current.get(part.id)?.replace(code, false)}
              onGone={() => heading.current?.focus()}
            />
          )}
          {status && <span className="shrink-0 px-3 text-muted-foreground">{LAB_WORDS.saved[status]}</span>}
        </div>
      ) : (
        (report ?? <p className="p-4 text-meta text-muted-foreground">{LAB_WORDS.choose}</p>)
      )}
      {part && (part.of === 'answer' || (part.of === 'worker' && part.id in system.workers)) && (
        <div className="flex max-h-1/3 shrink-0 items-start gap-2 overflow-auto border-b pl-3 text-meta">
          <div role="group" aria-label={LAB_WORDS.source.group} className="flex min-w-0 flex-1 flex-wrap gap-x-3">
            <Sources key={keyOf(part)} system={system} worker={part.of === 'worker' ? part.id : null} onConnect={onConnect} heading={heading} />
          </div>
          {part.of === 'worker' && (
            <div className="flex shrink-0">
              <Button variant="ghost" size="icon" aria-label={LAB_WORDS.copies(names[part.id])} title={LAB_WORDS.copies(names[part.id])} onClick={() => onCopy(part.id)}>
                <Copy />
              </Button>
              <Button variant="ghost" size="icon" aria-label={LAB_WORDS.removes(names[part.id])} title={LAB_WORDS.removes(names[part.id])} onClick={() => onRemove(part.id)}>
                <Trash2 />
              </Button>
            </div>
          )}
        </div>
      )}
      {/* a phone shows no canvas beside the panel, whose strip says it */}
      {part && unwired !== null && (
        <div className="shrink-0 border-b px-4 py-2 sm:hidden">
          <ErrorLine>{unwired}</ErrorLine>
        </div>
      )}
      {held?.conflict && <Conflict held={held} name={names[held.part.id]} onChoose={onChoose} />}
      {/* each stays mounted, so another selection keeps its undo history. A
          text replaced from another device mounts a new editor */}
      {[...parts.values()].filter((each) => each.part.of === 'worker').map(({ part: { id }, text, replaced, part: worker }) => (
        <div key={`${id}:${replaced}`} data-worker={id} hidden={part?.of !== 'worker' || part.id !== id} className="min-h-0 flex-1">
          <CodeEditor
            handle={(editor) => {
              if (editor) editors.current.set(id, editor)
            }}
            initial={() => text}
            onChange={(code) => onEdit(worker, code)}
            onSubmit={() => onApply(worker)}
            autoFocus={false}
            extensions={callMarks}
          />
        </div>
      ))}
      {part?.of === 'worker' && (
        <div className="max-h-1/2 shrink-0 space-y-3 overflow-auto border-t p-4">
          {unapplied !== null && (
            <div className="break-words whitespace-pre-wrap">
              <ErrorLine>{unapplied}</ErrorLine>
            </div>
          )}
          {latest ? (
            <Readings key={part.id} lab={lab} worker={part.id} latest={latest} names={names} edited={held?.text !== latest.system.workers[part.id]} />
          ) : (
            <Unsent />
          )}
        </div>
      )}
      {given && (
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <Value of={latest?.inputs[part.id]} />
        </div>
      )}
      {held && !given && part?.of === 'input' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-4">
          <Textarea
            id={`input-${part.id}`}
            aria-label={LAB_WORDS.part.input(names[part.id])}
            value={held.text}
            onChange={(event) => onEdit(held.part, event.target.value)}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? 'unreadable' : undefined}
            className="max-h-full font-mono text-code md:text-code"
          />
          {wrong && <ErrorLine id="unreadable">{LAB_WORDS.notJson}</ErrorLine>}
        </div>
      )}
      {(part?.of === 'output' || part?.of === 'answer') && (
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {!latest ? (
            <Unsent />
          ) : part.of === 'output' ? (
            <Output worker={part.id} latest={latest} names={names} />
          ) : (
            <Answer latest={latest} names={names} />
          )}
        </div>
      )}
    </section>
  )
}

// ⌘S, or Ctrl+S. By `code` where the keyboard writes another alphabet
const savesBy = ({ key, code, metaKey, ctrlKey, altKey, shiftKey }: KeyboardEvent) =>
  (metaKey || ctrlKey) && !altKey && !shiftKey && (key.toLowerCase() === 's' || (key > '~' && code === 'KeyS'))

// two devices edited the part, and neither version is dropped unasked
function Conflict({
  held: { part, conflict },
  name,
  onChoose,
}: {
  held: Edited
  name: string
  onChoose: (part: Editable, mine: boolean) => void
}) {
  const words = LAB_WORDS.conflict
  return (
    <div role="group" aria-label={words.choose(name)} className="flex max-h-1/2 shrink-0 flex-col gap-3 overflow-auto border-b p-4">
      <p className="text-meta">{words.says(name)}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="compact" onClick={() => onChoose(part, true)}>
          {words.mine}
        </Button>
        <Button size="compact" variant="outline" onClick={() => onChoose(part, false)}>
          {words.theirs}
        </Button>
      </div>
      <h3 className="text-meta font-medium">{words.other}</h3>
      {part.of === 'worker' ? <PythonCode code={conflict!.text} /> : <Value of={conflict!.text} />}
    </div>
  )
}

const Unsent = () => <p className="text-meta text-muted-foreground">{LAB_WORDS.empty}</p>
