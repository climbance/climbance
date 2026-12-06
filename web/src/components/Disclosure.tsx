import { useState, type ReactNode } from 'react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

// a row or a section that expands in place; the content mounts only while
// open, so what it loads is fetched on the first open
export function Disclosure({
  summary,
  defaultOpen = false,
  className,
  aside,
  onOpenChange,
  children,
}: {
  summary: (open: boolean) => ReactNode
  defaultOpen?: boolean
  className?: string
  // a control beside the trigger, such as a form's recall press, which the content opens under
  aside?: ReactNode
  // told on each open and close, such as by a card that widens while open
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const change = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
  }
  const trigger = (
    <CollapsibleTrigger
      className={cn('flex w-full items-baseline gap-3 text-left hover:bg-accent', className)}
    >
      {summary(open)}
    </CollapsibleTrigger>
  )
  return (
    <Collapsible open={open} onOpenChange={change}>
      {aside ? (
        <div className="flex flex-wrap items-center gap-2 [&>button]:w-auto [&>button]:flex-1">
          {trigger}
          {aside}
        </div>
      ) : (
        trigger
      )}
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  )
}
