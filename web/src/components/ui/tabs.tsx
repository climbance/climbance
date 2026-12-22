import { X } from 'lucide-react'
import type { ReactNode, Ref } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { OUTCOME, type Outcome } from '@/lib/verdicts'

// a row of tabs; the caller sets its height and spacing
export function TabList({
  ref,
  label,
  className,
  children,
}: {
  ref?: Ref<HTMLDivElement>
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div ref={ref} role="tablist" aria-label={label} className={cn('flex items-stretch gap-1', className)}>
      {children}
    </div>
  )
}

// one tab: the selected one carries the primary indicator under its label, as
// M3 draws a tab, and a closable one its own close press beside the label
export function Tab({
  selected,
  onSelect,
  controls,
  icon,
  tone,
  close,
  children,
}: {
  selected: boolean
  onSelect: () => void
  controls?: string
  icon?: ReactNode
  // the label in a verdict's colour, as an opened submission's
  tone?: Outcome
  close?: { label: string; onClose: () => void; disabled?: boolean }
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center border-b-2',
        selected ? 'border-primary' : 'border-transparent',
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selected}
        aria-controls={controls}
        onClick={onSelect}
        className={cn(
          'flex h-full items-center gap-2 px-2 font-medium text-muted-foreground hover:text-foreground aria-selected:text-foreground [&>svg]:size-4',
          tone && OUTCOME[tone].text,
        )}
      >
        {icon}
        {children}
      </button>
      {close && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={close.label}
          onClick={close.onClose}
          disabled={close.disabled}
        >
          <X className="size-3" />
        </Button>
      )}
    </div>
  )
}
