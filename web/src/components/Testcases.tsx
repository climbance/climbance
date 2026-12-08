import {
  ADD_CASE,
  RESET_CASES,
  TEST_RUN_CASES,
  blankDraft,
  caseName,
  fieldNames,
  removeCase,
  type CaseDraft,
} from '@climb/core'
import { Plus, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'

import { Disclosure } from '@/components/Disclosure'
import { Button } from '@/components/ui/button'

// the cases a test run takes, a row each in code type. A row opens to its
// fields, each argument a JSON field under its parameter's name
export function Testcases({
  drafts,
  names,
  onChange,
  onReset,
  invalid,
  disabled,
  reveal,
}: {
  drafts: CaseDraft[]
  names: string[] | null
  onChange: (drafts: CaseDraft[]) => void
  onReset: () => void
  // the case and field that did not parse at the last Run
  invalid: [number, number] | null
  disabled: boolean
  // a case to show, each time `at` moves: one a submission added
  reveal?: { index: number; at: number }
}) {
  // the case open for editing, if any
  const [open, setOpen] = useState<number | null>(null)
  const [revealed, setRevealed] = useState(reveal?.at)
  if (reveal && reveal.at !== revealed) {
    setRevealed(reveal.at)
    setOpen(reveal.index)
  }
  const [flagged, setFlagged] = useState(invalid)
  if (invalid !== flagged) {
    setFlagged(invalid)
    if (invalid) setOpen(invalid[0])
  }

  function edit(at: number, field: number, text: string) {
    onChange(
      drafts.map((draft, index) =>
        index === at ? draft.map((each, i) => (i === field ? text : each)) : draft,
      ),
    )
  }

  function remove(index: number) {
    onChange(drafts.filter((_, i) => i !== index))
    setOpen(null)
  }

  function add() {
    onChange([...drafts, open !== null && drafts[open] ? [...drafts[open]] : blankDraft(names)])
    setOpen(drafts.length)
  }

  return (
    // the list scrolls and the row of presses under it stays in view, however
    // short the area under the editor is dragged
    <div className="flex max-h-full min-h-0 flex-col text-meta">
      <ol className="min-h-0 divide-y overflow-auto border-b">
        {drafts.map((draft, at) => {
          const labels = fieldNames(draft, names)
          const line =
            labels.length === 1 && !names
              ? draft[0]
              : labels.map((name, i) => `${name} = ${draft[i]}`).join(', ')
          return (
            <li key={at} className="has-data-[state=open]:bg-muted">
              <Disclosure
                // opened from outside too: a case a submission added, or one that did not parse
                key={String(open === at)}
                defaultOpen={open === at}
                onOpenChange={(next) => setOpen(next ? at : null)}
                className="items-center gap-2.5 px-4 py-2 hover:bg-transparent"
                summary={() => (
                  <>
                    <span className="w-14 shrink-0 text-muted-foreground">{caseName(at)}</span>
                    <span className="min-w-0 flex-1 truncate font-mono">{line}</span>
                  </>
                )}
              >
                <div className="space-y-3 px-4 pb-3">
                  {labels.map((name, field) => {
                    const id = `case-${at}-${field}`
                    return (
                      <div key={id} className="space-y-1">
                        <label htmlFor={id} className="font-mono text-muted-foreground">
                          {name} =
                        </label>
                        <textarea
                          id={id}
                          rows={1}
                          spellCheck={false}
                          value={draft[field]}
                          onChange={(event) => edit(at, field, event.target.value)}
                          disabled={disabled}
                          aria-invalid={invalid?.[0] === at && invalid[1] === field}
                          className="field-sizing-content block w-full resize-none rounded-md bg-background px-3 py-2 font-mono text-code aria-invalid:ring-2 aria-invalid:ring-destructive"
                        />
                      </div>
                    )
                  })}
                  <Button
                    variant="ghost"
                    size="compact"
                    className="-ms-3"
                    onClick={() => remove(at)}
                    disabled={disabled}
                  >
                    <X />
                    {removeCase(caseName(at))}
                  </Button>
                </div>
              </Disclosure>
            </li>
          )
        })}
      </ol>
      <div className="flex shrink-0 flex-wrap items-center gap-1 px-2 py-1">
        {drafts.length < TEST_RUN_CASES && (
          <Button variant="ghost" size="compact" onClick={add} disabled={disabled}>
            <Plus />
            {ADD_CASE}
          </Button>
        )}
        <Button variant="ghost" size="compact" className="ml-auto" onClick={onReset} disabled={disabled}>
          <RotateCcw />
          {RESET_CASES}
        </Button>
      </div>
    </div>
  )
}
