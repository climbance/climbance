import { LAB_WORDS } from '@climb/core'
import { useEffect, useRef, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { portsOf, type Drawn } from '@/lab/layout'
import { ANSWER, sourcesOf } from '@/lab/pulling'
import { sourceOf, type SourceChange } from '@/lab/wires'
import { cn } from '@/lib/utils'

export type OnConnect = (name: 'connect' | 'delete', changes: SourceChange[]) => void

// what each input of a function receives from, or the Answer where `worker` is
// null: `web-app/pages/lab/panel.md`
export function Sources({ system, worker, onConnect, heading }: { system: Drawn; worker: string | null; onConnect: OnConnect; heading: RefObject<HTMLElement | null> }) {
  const ends =
    worker === null
      ? [{ end: ANSWER, name: LAB_WORDS.answer, label: LAB_WORDS.source.answer, why: null, waits: false }]
      : portsOf(system, worker).map(({ input, loose, waits }) => ({
          end: { worker, input },
          name: waits ?? input,
          label: waits ?? input,
          why: waits !== undefined ? LAB_WORDS.waiting.pointed : loose ? LAB_WORDS.loose([input]) : null,
          waits: waits !== undefined,
        }))
  // an input the code lost goes with its connection, and the focus with it
  const rows = ends.length
  const before = useRef(rows)
  useEffect(() => {
    if (rows < before.current && document.activeElement === document.body) heading.current?.focus()
    before.current = rows
  }, [rows, heading])
  return ends.map(({ end, name, label, why, waits }) => {
    const held = sourceOf(system, end)
    return (
      <div key={end.input ?? ''} className="flex min-w-0 items-center">
        <span aria-hidden className={cn('truncate', waits ? 'text-(--lab-active)' : why !== null && 'text-destructive')}>
          {label}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="compact"
              aria-label={[LAB_WORDS.source.of(name, held === null ? null : system.names[held]), why].filter(Boolean).join(', ')}
            >
              {held === null ? LAB_WORDS.source.none : system.names[held]} ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-96 w-auto min-w-48">
            {why !== null && <DropdownMenuLabel>{why}</DropdownMenuLabel>}
            <DropdownMenuRadioGroup
              value={held ?? ''}
              onValueChange={(next) => next !== (held ?? '') && onConnect(next ? 'connect' : 'delete', [{ ...end, old: held, new: next || null }])}
            >
              <DropdownMenuRadioItem value="">{LAB_WORDS.source.none}</DropdownMenuRadioItem>
              {sourcesOf(system, end).map((id) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  {system.names[id]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )
  })
}
