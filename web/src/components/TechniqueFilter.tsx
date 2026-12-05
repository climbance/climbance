import type { ListingView } from '@climb/core'
import { ChevronDown, Search, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'

function techniqueLabel(name: string) {
  const words = name.replaceAll('-', ' ').replace(/\bdp\b/g, 'DP')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function TechniqueFilter({
  tags,
  selected,
  onToggle,
}: {
  tags: ListingView['tags']
  selected: string[]
  onToggle: (name: string) => void
}) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase().replace(/[\s-]+/g, ' ')
  const matches = tags.filter(({ name }) => techniqueLabel(name).toLowerCase().includes(query))

  return (
    <>
      <Popover.Root onOpenChange={(open) => { if (!open) setSearch('') }}>
        <Popover.Trigger asChild>
          <Button variant="outline" size="sm">
            Techniques <ChevronDown aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            aria-label="Filter by technique"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 flex max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-1.5rem)] flex-col rounded-xl border bg-popover text-popover-foreground shadow-md"
          >
            <div className="relative m-3 mb-1">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Search techniques"
                placeholder="Search techniques"
                className="h-9 pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="max-h-72 overflow-y-auto overscroll-contain p-1.5">
              {matches.map(({ name, count }) => (
                <label
                  key={name}
                  className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-meta hover:bg-muted"
                >
                  <Checkbox checked={selected.includes(name)} onCheckedChange={() => onToggle(name)} />
                  <span>{techniqueLabel(name)}</span>
                  <span className="ml-auto text-muted-foreground tabular-nums">{count}</span>
                </label>
              ))}
              {matches.length === 0 && (
                <p role="status" className="px-3 py-2 text-meta text-muted-foreground">No matching techniques</p>
              )}
            </div>
            <div className="flex justify-end border-t p-1.5">
              <Popover.Close asChild><Button variant="ghost" size="sm">Done</Button></Popover.Close>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {selected.map((name) => (
        <Button
          key={name}
          variant="secondary"
          size="sm"
          aria-label={`Remove ${techniqueLabel(name)}`}
          onClick={() => onToggle(name)}
        >
          {techniqueLabel(name)} <X aria-hidden />
        </Button>
      ))}
    </>
  )
}
