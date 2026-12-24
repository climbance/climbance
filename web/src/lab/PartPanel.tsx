import { LAB_WORDS } from '@climb/core'
import type { Ref } from 'react'

import { CodeEditor } from '@/components/CodeEditor'
import { ErrorLine } from '@/components/ErrorLine'
import { Textarea } from '@/components/ui/textarea'
import type { Answered } from '@/lab/compare'
import type { Draft } from '@/lab/draft'
import type { Part } from '@/lab/part'
import { Answers, Output, Readings } from '@/lab/Readings'

// the part selected on the canvas: `web-app/pages/lab/README.md`
export function PartPanel({
  part,
  heading,
  draft,
  onEdit,
  onSend,
  onLeave,
  unreadable,
  latest,
  previous,
}: {
  part: Part | null
  // takes the focus as a part opens
  heading: Ref<HTMLHeadingElement>
  draft: Draft
  onEdit: (of: keyof Draft, name: string, text: string) => void
  onSend: () => void
  onLeave: () => void
  unreadable: string[]
  latest?: Answered
  previous?: Answered
}) {
  const wrong = part?.of === 'input' && unreadable.includes(part.name)
  return (
    <section
      aria-label={LAB_WORDS.panel}
      onKeyDown={(event) => {
        // the editor takes an Escape of its own, as to close its completions
        if (event.key === 'Escape' && !event.defaultPrevented && part) onLeave()
      }}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card"
    >
      {part ? (
        <h2 ref={heading} tabIndex={-1} className="flex h-8 shrink-0 items-center border-b px-3 text-meta font-medium -outline-offset-3!">
          <span className="truncate">{LAB_WORDS.part[part.of](part.name)}</span>
        </h2>
      ) : (
        <p className="p-4 text-meta text-muted-foreground">{LAB_WORDS.choose}</p>
      )}
      {/* each stays mounted, so another selection keeps its undo history */}
      {Object.keys(draft.workers).map((name) => (
        <div key={name} data-worker={name} hidden={part?.of !== 'worker' || part.name !== name} className="min-h-0 flex-1">
          <CodeEditor
            initial={() => draft.workers[name]}
            onChange={(code) => onEdit('workers', name, code)}
            onSubmit={onSend}
            autoFocus={false}
          />
        </div>
      ))}
      {part?.of === 'worker' && (
        <div className="max-h-1/2 shrink-0 overflow-auto border-t p-4">
          {latest ? (
            // a request's own key, so the code opens where this edit changed it
            <Readings key={`${latest.at}:${part.name}`} worker={part.name} latest={latest} previous={previous} />
          ) : (
            <Unsent />
          )}
        </div>
      )}
      {part?.of === 'input' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-4">
          <Textarea
            id={`input-${part.name}`}
            aria-label={LAB_WORDS.part.input(part.name)}
            value={draft.inputs[part.name] ?? ''}
            onChange={(event) => onEdit('inputs', part.name, event.target.value)}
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
            <Output worker={part.name} latest={latest} previous={previous} />
          ) : (
            <Answers latest={latest} previous={previous} />
          )}
        </div>
      )}
    </section>
  )
}

const Unsent = () => <p className="text-meta text-muted-foreground">{LAB_WORDS.empty}</p>
