import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { SectionHeading } from '@/components/SectionHeading'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

// the settings' sections, each a card of rows: `web-app/pages/settings/`

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <SectionHeading small title={title} />
      <SettingsCard>{children}</SettingsCard>
    </section>
  )
}

export function SettingsCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('divide-y divide-border rounded-lg bg-card', className)}>{children}</div>
}

/** One row: the label and its muted line at the left, the control at the right, wrapping under on a phone. */
export function SettingsRow({
  label,
  sub,
  htmlFor,
  tone,
  children,
}: {
  label: ReactNode
  sub?: ReactNode
  // the field the label names, so a press on the label focuses it
  htmlFor?: string
  tone?: 'destructive'
  children?: ReactNode
}) {
  const title = cn('text-meta font-medium', tone === 'destructive' && 'text-destructive')
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-[1_1_10rem] space-y-0.5">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className={title}>
            {label}
          </Label>
        ) : (
          <p className={title}>{label}</p>
        )}
        {sub && <div className="text-meta text-muted-foreground">{sub}</div>}
      </div>
      {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

/** A row that is itself the press: a chevron where it opens more, an icon where it acts at once. */
export function SettingsRowButton({
  label,
  aside,
  icon = <ChevronRight />,
  onClick,
}: {
  label: string
  aside?: ReactNode
  icon?: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 text-left text-meta font-medium transition-colors first:rounded-t-lg last:rounded-b-lg hover:bg-accent focus-visible:bg-accent focus-visible:outline-none [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
    >
      <span className="min-w-0 flex-1">{label}</span>
      {aside && <span className="font-normal text-muted-foreground">{aside}</span>}
      {icon}
    </button>
  )
}
