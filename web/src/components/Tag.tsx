import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type TagTone = 'neutral' | 'warning' | 'destructive'

const tones: Record<TagTone, string> = {
  neutral: 'bg-secondary text-secondary-foreground',
  warning: 'bg-tertiary-container text-on-tertiary-container',
  destructive: 'bg-error-container text-on-error-container',
}

// a short label beside a title, such as a problem's difficulty or a module's
// status: one shape wherever one reads
export function Tag({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: TagTone
  className?: string
}) {
  return (
    <span
      data-tone={tone}
      className={cn(
        'inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm px-2 py-0.5 font-mono text-micro font-semibold whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
