import { APP_HOME, BRAND_HOME } from '@climb/core'
import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { BrandSymbol, Logo } from '@/components/Brand'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { useFeatures, useHome } from '@/lib/features'
import { useEdgeFade } from '@/lib/overflow'
import { SECTIONS } from '@/lib/navSections'
import { cn } from '@/lib/utils'

const FADE = '1rem'

export function NavMenu() {
  const { pathname } = useLocation()
  const sections = useRef<HTMLDivElement>(null)
  const answers = useFeatures()
  const home = useHome() ?? APP_HOME
  const shown = SECTIONS.filter(({ feature }) => !feature || answers(feature))
  const fade = useEdgeFade(sections, [shown.length], FADE)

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
    <header className="border-b bg-background">
      <nav className="flex min-h-16 items-center gap-1 px-gutter py-3">
        {/* the logo reaches the user's home, as a site's own name does. A phone's
            width leaves room for the symbol alone */}
        <Link
          to={home}
          aria-label={BRAND_HOME}
          className="mr-1 flex shrink-0 items-center sm:mr-10"
        >
          <BrandSymbol px={24} className="size-6 text-brand sm:hidden" />
          <Logo className="hidden h-6 sm:block" />
        </Link>
        <div
          ref={sections}
          // the padding the margin takes back is room for a section's touch
          // area, which the scrolling row would otherwise clip
          className="-my-2 flex min-w-0 items-center gap-0 overflow-x-auto py-2 [scrollbar-width:none] sm:gap-1"
          style={fade}
        >
          {shown.map(({ label, to, owns }) => {
            const current = owns(pathname)
            return (
              <Button
                key={to}
                variant={current ? 'secondary' : 'ghost'}
                className={cn(!current && 'text-muted-foreground')}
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
