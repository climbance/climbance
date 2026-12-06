import { useState, type ReactNode } from 'react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

// a row or a section that expands in place; the content mounts only while
// open, so what it loads is fetched on the first open
export function Disclosure({
  summary,
  defaultOpen = false,
  className,
  children,
}: {
  summary: (open: boolean) => ReactNode
  defaultOpen?: boolean
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        className={cn('flex w-full items-baseline gap-3 text-left hover:bg-accent', className)}
      >
        {summary(open)}
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  )
}
