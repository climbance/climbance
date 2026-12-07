import { BREADCRUMB } from '@climb/core'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { BackLink } from '@/components/BackLink'
import { backRepeatsTab, crumbsOf, type Tab } from '@/lib/navSections'
import { cn } from '@/lib/utils'

type Props = {
  // the page the user came from, named by it. A section's root page carries
  // none, since the navigation reaches that page in one press
  back?: { to: string; label: string }
  breadcrumbs?: readonly Tab[]
  title: ReactNode
  // the one line identifying what the title names
  note?: ReactNode
  // beside the title: a running queue's score and its Stop
  aside?: ReactNode
  // a page of standing choices, such as the settings, titles itself in the
  // title role and its note in meta, below the display a reading page takes
  small?: boolean
}

// drawn outside the page's readings, so a page loading or failed still names
// itself and its way back: `web-app/areas.md`
export function PageHeader({ back, breadcrumbs, title, note, aside, small = false }: Props) {
  const { pathname } = useLocation()
  const crumbs = breadcrumbs ?? crumbsOf(pathname)
  return (
    <header className="space-y-3 pb-2">
      {back && !backRepeatsTab(pathname, back.to) && <BackLink {...back} />}
      {crumbs && (
        // one line: the last crumb is cut with an ellipsis, its full name kept
        // in the text for a screen reader and in the title for a hover
        <nav aria-label={BREADCRUMB} className="eyebrow flex min-w-0 gap-2 text-muted-foreground">
          {crumbs.map((crumb, i) => (
            <span key={crumb.href} className={cn('flex gap-2', i === crumbs.length - 1 ? 'min-w-0' : 'shrink-0')}>
              {i > 0 && <span aria-hidden>/</span>}
              <Link
                to={crumb.href}
                title={crumb.label}
                className="truncate underline-offset-4 hover:text-foreground hover:underline"
              >
                {crumb.label}
              </Link>
            </span>
          ))}
        </nav>
      )}
      <div className="flex items-end gap-stack">
        <h1 className={cn('min-w-0 flex-1 break-words', small ? 'text-title font-semibold' : 'text-display')}>
          {title}
        </h1>
        {aside}
      </div>
      {note && (
        <div className={cn('max-w-prose text-muted-foreground', small ? 'text-meta' : 'text-body')}>{note}</div>
      )}
    </header>
  )
}
