import { APP_HOME, BRAND_HOME } from '@climb/core'
import { useRef } from 'react'
import { Link, useLocation } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { BrandSymbol, Logo } from '@/components/Brand'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { useFeatures, useHome } from '@/lib/features'
import { useMarkedInView } from '@/lib/markedInView'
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

  useMarkedInView(sections, [pathname, shown.length], FADE)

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
