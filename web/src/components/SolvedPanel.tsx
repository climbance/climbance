import type { SolvedView } from '@climb/core'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { BrandSymbol } from '@/components/Brand'
import { Button } from '@/components/ui/button'

// a solve's moment, in the Solved tab under the code that solved it. The
// panel reads in the dark scheme's tokens in either scheme: `web-app/brand.md`
export function SolvedPanel({
  view,
  next,
  other,
}: {
  view: SolvedView
  next: { to: string; label: string }
  other: { to: string; label: string } | null
}) {
  return (
    <section
      aria-label={view.heading}
      className="@container relative overflow-hidden rounded-lg bg-brand-wash text-brand-deep scheme-dark"
    >
      <div className="relative space-y-2 px-5 py-3 @lg:space-y-3 @lg:px-6 @lg:py-5 @lg:pr-40">
        <h2 className="text-heading font-semibold @lg:text-headline">{view.heading}</h2>
        {view.earned.length > 0 && (
          // 560px, so a sentence does not leave its last word alone on a line
          <div className="max-w-140 space-y-0.5">
            {view.earned.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-x-2 gap-y-1 @lg:pt-1">
          <Button asChild>
            <Link to={next.to}>
              {next.label}
              <ArrowRight />
            </Link>
          </Button>
          {other && (
            <Button asChild variant="ghost">
              <Link to={other.to}>{other.label}</Link>
            </Button>
          )}
        </div>
      </div>
      <BrandSymbol className="absolute right-5 -bottom-5 hidden size-32 text-brand @lg:block" />
    </section>
  )
}
