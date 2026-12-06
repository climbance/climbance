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

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// the cases a test run takes, each argument a JSON field under its parameter's
// name: the samples to start, edited, removed or added to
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
  const [shown, setShown] = useState(0)
  const [revealed, setRevealed] = useState(reveal?.at)
  if (reveal && reveal.at !== revealed) {
    setRevealed(reveal.at)
    setShown(reveal.index)
  }
  const at = Math.min(shown, drafts.length - 1)
  const one = drafts[at]

  function edit(field: number, text: string) {
    onChange(drafts.map((draft, index) => (index === at ? draft.map((each, i) => (i === field ? text : each)) : draft)))
  }

  function remove(index: number) {
    onChange(drafts.filter((_, i) => i !== index))
    if (index <= at && at > 0) setShown(at - 1)
  }

  function add() {
    onChange([...drafts, one ? [...one] : blankDraft(names)])
    setShown(drafts.length)
  }

  return (
    <div className="space-y-stack text-meta">
      <div className="flex flex-wrap items-center gap-1">
        <div role="tablist" aria-label="Cases" className="flex flex-wrap gap-1">
          {drafts.map((_, index) => (
            <div
              key={index}
              className={cn(
                'group flex h-8 items-center rounded-md hover:bg-accent',
                index === at && 'bg-accent',
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={index === at}
                onClick={() => setShown(index)}
                className="h-full pl-3 pr-1 font-medium"
              >
                {caseName(index)}
              </button>
              <button
                type="button"
                aria-label={removeCase(caseName(index))}
                onClick={() => remove(index)}
                disabled={disabled}
                className="mr-1 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
        {drafts.length < TEST_RUN_CASES && (
          <Button variant="ghost" size="icon-sm" aria-label={ADD_CASE} title={ADD_CASE} onClick={add} disabled={disabled}>
            <Plus />
          </Button>
        )}
        <Button variant="ghost" size="sm" className="ml-auto" onClick={onReset} disabled={disabled}>
          <RotateCcw />
          {RESET_CASES}
        </Button>
      </div>
      {one && (
        <div role="tabpanel" className="space-y-3">
          {fieldNames(one, names).map((name, field) => {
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
                  value={one[field]}
                  onChange={(event) => edit(field, event.target.value)}
                  disabled={disabled}
                  aria-invalid={invalid?.[0] === at && invalid[1] === field}
                  className="field-sizing-content block w-full resize-none rounded-md bg-muted px-3 py-2 font-mono text-body outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-2 aria-invalid:ring-destructive"
                />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
