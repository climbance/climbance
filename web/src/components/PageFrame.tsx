import { byKnowledgeOrder, KNOWLEDGE_HOME_TAB, SECTION_KNOWLEDGE } from '@climb/core'
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router'

import { useLearner } from '@/knowledge/learner'
import { modulePath } from '@/knowledge/paths'
import { useMarkedInView } from '@/lib/markedInView'
import { markedTab, sectionOf, type Tab } from '@/lib/navSections'
import { useEdgeFade } from '@/lib/overflow'
import { cn } from '@/lib/utils'

const FADE = '1rem'

type Slots = { sidebar: HTMLElement | null; rail: HTMLElement | null; widen: (wide: boolean) => void }
const SlotsContext = createContext<Slots>({ sidebar: null, rail: null, widen: () => {} })

// Equal outer tracks keep the main column centred even when a side is empty.
// A practice screen draws its own bar across the window, with no section navigation
export function PageFrame({ children, practice = false }: { children: ReactNode; practice?: boolean }) {
  const { pathname } = useLocation()
  const owner = practice ? undefined : sectionOf(pathname)
  // a section with no pages to list draws no sidebar
  const section = owner?.tabs?.length === 0 ? undefined : owner
  const [sidebar, setSidebar] = useState<HTMLElement | null>(null)
  const [rail, setRail] = useState<HTMLElement | null>(null)
  const [wide, widen] = useState(false)
  return (
    <SlotsContext.Provider value={{ sidebar, rail, widen }}>
      <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] frame:grid-cols-[var(--frame-side)_minmax(0,1fr)_var(--frame-side)]">
        <div className={cn('hidden border-r lg:w-56 frame:w-full', !practice && 'lg:has-[nav]:block')}>
          {/* the main bar is 4rem tall, and the rule runs to the window's foot */}
          <div
            ref={setSidebar}
            className="sticky top-0 max-h-dvh min-h-[calc(100dvh-4rem)] space-y-4 overflow-y-auto px-4 py-8"
          >
            {section && <SectionNav label={section.label} tabs={section.tabs} vertical />}
          </div>
        </div>
        {section && (
          <div className="border-b px-gutter lg:hidden">
            <SectionNav label={section.label} tabs={section.tabs} />
          </div>
        )}
        <main
          className={cn(
            practice
              ? 'w-full min-w-0 lg:col-span-full'
              : 'mx-auto w-full max-w-content min-w-0 px-gutter py-8 lg:col-start-2 lg:px-10',
            // over the right column too, its left edge where the centred column's is
            wide &&
              'frame:col-end-4 frame:mr-0 frame:ml-[max(0px,calc((100%-var(--frame-side)-var(--container-content))/2))] frame:w-auto frame:max-w-none',
          )}
        >
          {children}
        </main>
        <aside
          ref={setRail}
          aria-label="Page context"
          className="hidden min-w-0 space-y-section px-gutter frame:sticky frame:top-0 frame:col-start-3 frame:max-h-dvh frame:self-start frame:overflow-y-auto frame:py-8 frame:not-empty:block"
        />
      </div>
    </SlotsContext.Provider>
  )
}

/** Takes the right column's space for the main column while mounted: the cards graph. */
export function WideMain() {
  const { widen } = useContext(SlotsContext)
  useEffect(() => {
    widen(true)
    return () => widen(false)
  }, [widen])
  return null
}

// what a page holds beside its reading: a card's act and ladder. In the
// frame's right column on a wide screen, and where the page puts it, under
// the title, on a narrower one
export function Rail({ children }: { children: ReactNode }) {
  const { rail } = useContext(SlotsContext)
  const wide = useSyncExternalStore(
    subscribeWide,
    () => WIDE.matches,
    () => false,
  )
  return rail && wide ? (
    createPortal(children, rail)
  ) : (
    <div className="space-y-section">{children}</div>
  )
}

// `frame:` in `index.css`, where the frame draws its right column
const WIDE =
  typeof window === 'undefined'
    ? ({ matches: false } as MediaQueryList)
    : window.matchMedia('(min-width: 72rem)')
function subscribeWide(change: () => void) {
  WIDE.addEventListener?.('change', change)
  return () => WIDE.removeEventListener?.('change', change)
}

// a sidebar a page area draws itself, as the author area's
export function Sidebar({ children }: { children: ReactNode }) {
  const { sidebar } = useContext(SlotsContext)
  return sidebar ? createPortal(children, sidebar) : null
}

function SectionNav({
  label,
  tabs,
  vertical = false,
}: {
  label: string
  tabs: readonly Tab[] | null
  vertical?: boolean
}) {
  return tabs ? (
    <Tabs label={label} tabs={tabs} vertical={vertical} />
  ) : (
    <KnowledgeTabs vertical={vertical} />
  )
}

function KnowledgeTabs({ vertical }: { vertical: boolean }) {
  const { catalog } = useLearner()
  const modules = byKnowledgeOrder(catalog?.courses ?? [], (c) => c.slug).map((course) => ({
    label: course.title,
    href: modulePath(course.slug),
  }))
  return (
    <Tabs label={SECTION_KNOWLEDGE} tabs={[KNOWLEDGE_HOME_TAB, ...modules]} vertical={vertical} />
  )
}

// a list down the sidebar on a desk, and a row of underlined tabs on a phone
function Tabs({
  label,
  tabs,
  vertical,
}: {
  label: string
  tabs: readonly Tab[]
  vertical: boolean
}) {
  const { pathname } = useLocation()
  const marked = markedTab(pathname, tabs)
  const row = useRef<HTMLElement>(null)
  const fade = useEdgeFade(row, [tabs.length], FADE)
  useMarkedInView(row, [marked?.href, tabs.length], FADE)
  return (
    <nav
      ref={row}
      aria-label={label}
      style={vertical ? undefined : fade}
      className={cn(
        vertical
          ? 'flex flex-col gap-0.5'
          : '-mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]',
      )}
    >
      {vertical && <p className="eyebrow px-3 pb-2 text-muted-foreground">{label}</p>}
      {tabs.map((tab) => {
        const on = tab === marked
        return (
          <Link
            key={tab.href}
            to={tab.href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'text-meta font-semibold whitespace-nowrap',
              vertical
                ? cn(
                    'rounded-md px-3 py-2',
                    on
                      ? 'bg-secondary text-secondary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                : cn(
                    'shrink-0 border-b-2 py-3',
                    on
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  ),
            )}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
