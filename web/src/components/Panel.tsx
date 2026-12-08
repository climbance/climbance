import type { ReactNode } from 'react'

import { BrandSymbol } from '@/components/Brand'
import { cn } from '@/lib/utils'

// a bordered block on the card surface: what a page holds beside its reading,
// as the run's counts on a card and the press that starts a sitting
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-stack rounded-lg bg-card p-inset', className)}>{children}</div>
  )
}

// the same edge with no inset, for a panel headed by its strip
export function PanelFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('overflow-hidden rounded-lg bg-card', className)}>{children}</div>
}

// the strip heading a panel: it names what the panel holds, and where it
// names a record it opens it
export function PanelStrip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-baseline gap-x-3 gap-y-1 bg-primary-container px-inset py-3 text-on-primary-container',
        className,
      )}
    >
      {children}
    </div>
  )
}

// one count and what it counts, read as a pair
export function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <span className="flex flex-col leading-tight">
      <span className="text-headline font-normal tabular-nums">{value}</span>
      <span className="text-meta text-muted-foreground">{label}</span>
    </span>
  )
}

// the counts of one panel, in a row that wraps
export function Stats({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-8 gap-y-stack">{children}</div>
}

// the page's one act, set out on the brand's wash: what to do next and the
// press that does it, as the board's next pick. The press stays Ink, and the
// symbol leaves when the text needs its room: `web-app/brand.md`
export function Hero({
  label,
  title,
  note,
  children,
  held,
}: {
  label: string
  title?: ReactNode
  note?: ReactNode
  children: ReactNode
  // the hero's space kept while its act is chosen: the content laid out but
  // unseen, and `held` read out in its place
  held?: string
}) {
  return (
    <section
      aria-busy={held ? true : undefined}
      className="@container relative overflow-hidden rounded-lg bg-brand-wash text-brand-deep"
    >
      {held && <p role="status" className="sr-only">{held}</p>}
      <div className={cn('relative space-y-4 px-6 py-7 sm:px-9 sm:py-9 @2xl:pr-[18.5rem]', held && 'invisible')}>
        <p className="eyebrow">{label}</p>
        {title && <h2 className="text-headline">{title}</h2>}
        {note && <p className="max-w-prose">{note}</p>}
        <div className="flex flex-wrap gap-2 pt-2">{children}</div>
      </div>
      {/* at most the hero's height, so a short hero cuts it at the bottom alone */}
      <div className="absolute top-6 right-6 bottom-0 hidden items-end @2xl:flex">
        <BrandSymbol className="aspect-square h-full max-h-[250px] w-auto translate-y-8 text-brand" />
      </div>
    </section>
  )
}
