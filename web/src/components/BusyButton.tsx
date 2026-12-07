import { LoaderCircle } from 'lucide-react'
import type { ComponentProps } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// a press whose act is running: its label stays, transparent under a spinner,
// so the press keeps its width and its name: `web-app/design-system.md`
export function BusyButton({
  busy,
  disabled,
  children,
  ...props
}: ComponentProps<typeof Button> & { busy: boolean }) {
  return (
    <Button {...props} disabled={disabled || busy} aria-busy={busy || undefined}>
      {/* the button's own gap, inherited, spaces an icon from the label */}
      <span className={cn('inline-flex items-center gap-[inherit]', busy && 'opacity-0')}>
        {children}
      </span>
      {busy && (
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <LoaderCircle className="motion-safe:animate-spin" />
        </span>
      )}
    </Button>
  )
}
