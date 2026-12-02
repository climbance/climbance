import { AI_ENGINEERING_MENU, ALGORITHMS_MENU, byKnowledgeOrder, SECTION_AI_ENGINEERING, SECTION_ALGORITHMS, SECTION_KNOWLEDGE } from '@climb/core'
import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { useEdgeFade } from '@/lib/overflow'
import { cn } from '@/lib/utils'
import { useLearner } from '@/knowledge/learner'
import { modulePath } from '@/knowledge/paths'

const SECTIONS = [
  {
    label: SECTION_AI_ENGINEERING,
    to: AI_ENGINEERING_MENU[0].href,
    owns: (path: string) => path === '/ai-engineering' || path.startsWith('/ai-engineering/'),
  },
  {
    label: SECTION_ALGORITHMS,
    to: ALGORITHMS_MENU[0].href,
    owns: (path: string) => path === '/algorithms' || path.startsWith('/algorithms/'),
  },
  {
    label: SECTION_KNOWLEDGE,
    to: '/knowledge',
    owns: (path: string) => path === '/knowledge' || path.startsWith('/knowledge/'),
  },
]

const FADE = '1rem'

// `width` is the main column's, so the bar's ends line up with the page's
export function NavMenu({ width }: { width: string }) {
  const { pathname } = useLocation()
  const sections = useRef<HTMLDivElement>(null)
  const fade = useEdgeFade(sections, [], FADE)

  // Bring the selected section into view on a narrow screen.
  useEffect(() => {
    const row = sections.current
    const marked = row?.querySelector('[aria-current="page"]')
    if (!row || !marked) return
    // the row alone scrolls: scrollIntoView would move the page sideways too.
    // The margin clears the fade, which would otherwise cover the marked one
    const margin =
      parseFloat(FADE) * parseFloat(getComputedStyle(document.documentElement).fontSize)
    const align = () => {
      const over = marked.getBoundingClientRect().right + margin - row.getBoundingClientRect().right
      if (over > 0) row.scrollLeft += over
    }
    align()
    // the web font widens the labels after the first layout
    const observer = new ResizeObserver(align)
    observer.observe(marked)
    observer.observe(row)
    return () => observer.disconnect()
  }, [pathname])

  return (
    <header className="border-b">
      <nav className={cn('mx-auto flex items-center gap-1 px-gutter py-2', width)}>
        {/* the wordmark reaches the board, as a site's own name does */}
        <Link
          to={AI_ENGINEERING_MENU[0].href}
          className={cn(
            'mr-1 flex shrink-0 items-center gap-2 whitespace-nowrap sm:mr-4',
            'font-semibold underline-offset-4 hover:underline',
          )}
        >
          {/* the flame dot the site's wordmark carries, and alone at phone
              width, where the navigation needs the room */}
          <span aria-hidden className="size-2.5 rounded-full bg-brand" />
          <span className="sr-only sm:not-sr-only">Climbance</span>
        </Link>
        <div
          ref={sections}
          // the padding the margin takes back is room for a section's touch
          // area, which the scrolling row would otherwise clip
          className="-my-2 flex min-w-0 items-center gap-0 overflow-x-auto py-2 [scrollbar-width:none] sm:gap-1"
          style={fade}
        >
          {SECTIONS.map(({ label, to, owns }) => {
            const current = owns(pathname)
            return (
              <Button
                key={to}
                variant={current ? 'secondary' : 'ghost'}
                size="sm"
                className="max-sm:px-1"
                asChild
              >
                <Link to={to} aria-current={current ? 'page' : undefined}>
                  {label}
                </Link>
              </Button>
            )
          })}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <ThemeToggle />
          <AccountMenu />
        </div>
      </nav>
    </header>
  )
}

export function AlgorithmsMenu() {
  return <SectionMenu label={SECTION_ALGORITHMS} links={ALGORITHMS_MENU} />
}

export function AIEngineeringMenu() {
  return <SectionMenu label={SECTION_AI_ENGINEERING} links={AI_ENGINEERING_MENU} />
}

export function KnowledgeMenu() {
  const { catalog } = useLearner()
  const links = byKnowledgeOrder(catalog?.courses ?? [], (c) => c.slug)
    .map((course) => ({ label: course.title, href: modulePath(course.slug) }))
  return <SectionMenu label={SECTION_KNOWLEDGE} links={links} />
}

function SectionMenu({ label, links }: { label: string; links: readonly { label: string; href: string }[] }) {
  return (
    <div className="space-y-section">
      {links.length > 0 && <nav aria-label={label} className="flex flex-wrap gap-2 border-b pb-2">
        {links.map(({ href, label }) => (
          <NavLink
            end
            key={href}
            to={href}
            className={({ isActive }) => cn(
              'rounded-full px-3 py-2 text-meta font-medium hover:bg-muted',
              isActive && 'bg-muted',
            )}
          >
            {label}
          </NavLink>
        ))}
      </nav>}
      <Outlet />
    </div>
  )
}
