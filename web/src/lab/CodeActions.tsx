import { LAB_WORDS } from '@climb/core'
import { Check } from 'lucide-react'
import { useState } from 'react'

import { api, type WorkerRevision } from '@/api/client'
import { described } from '@/api/useLoaded'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { whyFailed } from '@/lab/edits'

// applies a function's draft, discards it or brings back code that ran. The
// last two change the draft alone, and either can be undone:
// `web-app/pages/lab/README.md`
export function CodeActions({
  lab,
  worker,
  text,
  applied,
  applying,
  onApply,
  onReplace,
  onGone,
}: {
  lab: string
  worker: string
  text: string
  // the code requests run, which Discard returns to
  applied: string
  applying: boolean
  onApply: () => void
  onReplace: (code: string) => void
  // the press that held the focus has gone
  onGone: () => void
}) {
  const [replaced, setReplaced] = useState<{ before: string; after: string } | null>(null)
  const [listed, setListed] = useState<WorkerRevision[] | string | null>(null)
  const undoable = replaced?.after === text

  function replace(code: string) {
    if (code === text) return
    setReplaced({ before: text, after: code })
    onReplace(code)
  }

  function undo() {
    if (!replaced) return
    setReplaced(null)
    onReplace(replaced.before)
    if (replaced.before === applied) onGone()
  }

  async function list() {
    setListed(null)
    try {
      const { data, error } = await api.GET('/api/labs/{lab_id}/workers/{part_id}/revisions', {
        params: { path: { lab_id: lab, part_id: worker } },
      })
      setListed(data ? data.toReversed() : described(error))
    } catch (failure) {
      setListed(whyFailed(failure))
    }
  }

  return (
    <>
      {(applying || text !== applied) && (
        <Button size="compact" busy={applying} onClick={onApply}>
          {LAB_WORDS.apply}
        </Button>
      )}
      {/* one press for the two, so the focus stays on it */}
      {(undoable || text !== applied) && (
        <Button variant="ghost" size="compact" onClick={() => (undoable ? undo() : replace(applied))}>
          {undoable ? LAB_WORDS.undo : LAB_WORDS.discard}
        </Button>
      )}
      <DropdownMenu onOpenChange={(open) => open && void list()}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="compact">
            {LAB_WORDS.versions} ▾
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-96 w-auto min-w-48">
          {Array.isArray(listed) && listed.length > 0 ? (
            listed.map(({ number, code, created_at }) => (
              <DropdownMenuItem key={number} onSelect={() => replace(code)}>
                <Check aria-hidden className={code === text ? '' : 'invisible'} />
                {LAB_WORDS.version(number, moment(created_at))}
              </DropdownMenuItem>
            ))
          ) : (
            <DropdownMenuItem disabled>{Array.isArray(listed) ? LAB_WORDS.unversioned : (listed ?? LAB_WORDS.listing)}</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

// the time alone for today, in the browser's own zone
function moment(at: string): string {
  const then = new Date(at)
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  const today = then.toDateString() === new Date().toDateString()
  return then.toLocaleString('en', today ? time : { ...time, month: 'short', day: 'numeric' })
}
