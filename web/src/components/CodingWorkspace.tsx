import { APP_HOME, BRAND_HOME, RESULTS, SOLVED_TAB, TESTCASE } from '@climb/core'
import { Check } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useDefaultLayout, usePanelRef } from 'react-resizable-panels'
import { Link } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { BrandSymbol } from '@/components/Brand'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Tab, TabList } from '@/components/ui/tabs'
import { useHome } from '@/lib/features'
import { useMarkedInView } from '@/lib/markedInView'
import { useMedia } from '@/lib/media'
import { cn } from '@/lib/utils'
import type { Outcome } from '@/lib/verdicts'

// Tailwind's lg: under it the panes stack or switch, and nothing resizes
const DESK = '(min-width: 64rem)'

// a sitting's one toolbar, in place of the main navigation: the way back and
// the title at the left, the sitting's own controls, the scheme and the
// account at the right. A test and a queue open on it too, their progress in
// `status`. `web-app/pages/shell/README.md`
export function WorkspaceHeader({
  navigation,
  title,
  status,
  actions,
  practice = false,
}: {
  navigation?: ReactNode
  title?: string
  status?: ReactNode
  actions?: ReactNode
  // a test's or a queue's bar: one row on a phone, as `PracticeScreen` gives
  practice?: boolean
}) {
  const home = useHome() ?? APP_HOME
  const symbol = (
    // the symbol alone: the sitting needs the room, and no other brand stands
    // here while the reader works
    <Link to={home} aria-label={BRAND_HOME} className="flex size-6 items-center">
      <BrandSymbol px={24} className="size-6 text-brand" />
    </Link>
  )
  const heading = title && <h1 className="min-w-0 truncate text-body font-semibold">{title}</h1>
  if (practice) {
    // a phone hides the scheme and the account; a status that does not fit
    // goes under the title, and the presses stay at the top right
    return (
      <header className="sticky top-0 z-10 shrink-0 bg-background px-4">
        <div className="flex min-h-14 items-start gap-3 py-2">
          <div className="flex h-10 items-center">{symbol}</div>
          <div className="flex min-h-10 min-w-0 flex-1 flex-wrap content-center items-center gap-x-3 gap-y-1">
            {navigation}
            {heading}
            {status}
          </div>
          <div className="flex min-h-10 shrink-0 items-center gap-3">
            {actions}
            <div className="hidden items-center gap-3 sm:flex">
              {actions && <span aria-hidden className="mx-1 h-6 w-px bg-border" />}
              <ThemeToggle />
              <AccountMenu />
            </div>
          </div>
        </div>
      </header>
    )
  }
  return (
    <header className="sticky top-0 z-10 shrink-0 bg-background px-4">
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2">
        {symbol}
        {navigation}
        {heading}
        {status}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {actions}
          {actions && <span aria-hidden className="mx-1 hidden h-6 w-px bg-border sm:block" />}
          {/* a phone keeps the row for the work: both sit on every other page */}
          <div className="hidden items-center gap-3 sm:flex">
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </div>
    </header>
  )
}

// a sitting's window: the toolbar over what fills the rest. One component for
// a sitting that is opening and one that is open, so the toolbar stays mounted
export function WorkspaceFrame({
  navigation,
  title,
  actions,
  children,
}: {
  navigation?: ReactNode
  title?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex h-dvh flex-none! flex-col">
      <WorkspaceHeader navigation={navigation} title={title} actions={actions} />
      {children}
    </div>
  )
}

// one panel of a workspace: a strip naming it, a body that scrolls on its
// own, and the panel's presses in a footer that stays in view
export function WorkspacePane({
  label,
  icon,
  actions,
  footer,
  flush = false,
  deskHeader = false,
  children,
}: {
  label: string
  icon?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  // the body runs edge to edge, as the editor does
  flush?: boolean
  // a phone's tabs already name the pane
  deskHeader?: boolean
  children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card"
    >
      <div
        className={cn(
          'h-8 shrink-0 items-center gap-2 border-b px-3 text-meta font-medium',
          deskHeader ? 'hidden lg:flex' : 'flex',
        )}
      >
        <span aria-hidden className="text-muted-foreground [&>svg]:size-4">
          {icon}
        </span>
        <h2 className="min-w-0 truncate">{label}</h2>
        {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
      </div>
      <div className={cn('min-h-0 flex-1 overflow-auto', !flush && 'p-4')}>{children}</div>
      {footer && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t px-3 py-2">
          {footer}
        </div>
      )}
    </section>
  )
}

export interface PaneTab {
  id: string
  label: string
  icon?: ReactNode
  // a submission's verdict, coloring its label
  tone?: Outcome
  onClose?: () => void
  closeLabel?: string
}

// a pane's own tabs, for the row a phone switches panes in
export type PaneSide = { tabs: PaneTab[]; active: string; onSelect: (id: string) => void }

// a pane whose strip holds tabs rather than one name: the problem beside its
// submissions, each opened submission a tab that closes
export function TabbedPane({
  label,
  tabs,
  active,
  onSelect,
  deskTabs = false,
  kept = [],
  children,
}: {
  label: string
  tabs: PaneTab[]
  active: string
  onSelect: (id: string) => void
  // a phone's one tab row holds these tabs, as `PaneSide` gives
  deskTabs?: boolean
  // These panels keep their own scroll containers when hidden.
  kept?: { id: string; content: ReactNode }[]
  children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card"
    >
      <TabList label={label} className={cn('h-8 shrink-0 overflow-x-auto border-b px-2 text-meta', deskTabs && 'max-lg:hidden')}>
        {tabs.map((tab) => (
          <Tab
            key={tab.id}
            selected={tab.id === active}
            onSelect={() => onSelect(tab.id)}
            icon={tab.icon}
            tone={tab.tone}
            close={tab.onClose && { label: tab.closeLabel ?? '', onClose: tab.onClose }}
          >
            {tab.label}
          </Tab>
        ))}
      </TabList>
      {kept.map(({ id, content }) => (
        <div
          key={id}
          role="tabpanel"
          hidden={active !== id}
          className="min-h-0 flex-1 overflow-auto p-4"
        >
          {content}
        </div>
      ))}
      {!kept.some(({ id }) => active === id) && (
        <div role="tabpanel" className="min-h-0 flex-1 overflow-auto p-4">
          {children}
        </div>
      )}
    </section>
  )
}

// the panes side by side, each width dragged by the gap between two panes.
// The widths are kept in the browser: they are about the screen, not the user
function Split({ id, sizes, children }: { id: string; sizes: number[]; children: ReactNode[] }) {
  const layout = useDefaultLayout({ id: `workspace-${id}`, storage: localStorage })
  return (
    <ResizablePanelGroup
      id={`workspace-${id}`}
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
      className="min-h-0 flex-1 px-2 pb-2"
    >
      {children.map((pane, index) => (
        <Fragment key={index}>
          {index > 0 && (
            <ResizableHandle
              className={cn(
                'w-2 bg-transparent after:w-2',
                'before:absolute before:inset-y-3 before:left-1/2 before:w-0.5 before:-translate-x-1/2 before:rounded-full before:transition-colors',
                'hover:before:bg-outline focus-visible:ring-0 data-[separator=active]:before:bg-primary',
              )}
            />
          )}
          <ResizablePanel id={`pane-${index}`} defaultSize={`${sizes[index]}`} minSize="20">
            {pane}
          </ResizablePanel>
        </Fragment>
      ))}
    </ResizablePanelGroup>
  )
}

export type ResultsTab = 'solved' | 'testcase' | 'results'

// the area under the editor before a run: the strip, three case rows and the
// presses under them. Then the least it grows to once a result is there to
// read, more on a phone so the solved panel's presses fit:
// `web-app/pages/problems/problem/screen.md`
const RESULTS_START = '11.5rem'
const RESULTS_GROWN = 45
const RESULTS_GROWN_PHONE = 60

// the editor over its results, the line between them dragged as the gap
// between panes is, and the height kept with the widths. A sitting that runs
// its own cases adds a Testcase tab beside the results
export function EditorWithResults({
  editor,
  status,
  testcase,
  tab = 'results',
  onTab,
  solved,
  grow,
  children,
}: {
  editor: ReactNode
  // a run or a solve's id: each new one grows the area under the editor
  grow?: string
  // a solve's panel: the strip's first tab once there is one
  solved?: ReactNode
  // the strip's right end: what Run takes, or the last run's summary
  status?: ReactNode
  testcase?: ReactNode
  tab?: ResultsTab
  onTab?: (tab: ResultsTab) => void
  children: ReactNode
}) {
  const layout = useDefaultLayout({ id: 'workspace-results', storage: localStorage })
  const results = usePanelRef()
  useEffect(() => {
    const panel = results.current
    if (grow === undefined || !panel) return
    const grown = matchMedia('(max-width: 40rem)').matches ? RESULTS_GROWN_PHONE : RESULTS_GROWN
    if (panel.getSize().asPercentage < grown) panel.resize(`${grown}%`)
  }, [grow, results])
  const tabs: { id: ResultsTab; label: string; icon?: ReactNode }[] = [
    ...(solved
      ? [
          {
            id: 'solved' as const,
            label: SOLVED_TAB,
            icon: <Check className="text-verdict-passed" />,
          },
        ]
      : []),
    { id: 'testcase', label: TESTCASE },
    { id: 'results', label: RESULTS },
  ]
  return (
    <ResizablePanelGroup
      id="workspace-results"
      orientation="vertical"
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
    >
      <ResizablePanel id="editor" minSize="20">
        {editor}
      </ResizablePanel>
      {/* a grip on the line, so the split reads as one to drag */}
      <ResizableHandle
        withHandle
        className="border-t bg-transparent after:h-2.5 focus-visible:ring-0 aria-[orientation=horizontal]:h-2.5 [&>div]:transition-colors hover:[&>div]:bg-outline data-[separator=active]:[&>div]:bg-primary"
      />
      <ResizablePanel id="results" panelRef={results} defaultSize={RESULTS_START} minSize="10">
        <section aria-label={RESULTS} className="flex h-full min-h-0 flex-col overflow-auto">
          <div className="flex h-8 shrink-0 items-center gap-2 border-b px-3 text-meta">
            {testcase ? (
              <TabList label={RESULTS} className="h-full">
                {tabs.map(({ id, label, icon }) => (
                  <Tab
                    key={id}
                    selected={tab === id}
                    onSelect={() => onTab?.(id)}
                    controls={`results-${id}`}
                    icon={icon}
                  >
                    {label}
                  </Tab>
                ))}
              </TabList>
            ) : (
              <h2 className="font-medium">{RESULTS}</h2>
            )}
            {/* read aloud, so a run's progress and its summary are heard */}
            <div aria-live="polite" className="ml-auto min-w-0 truncate text-muted-foreground">
              {status}
            </div>
          </div>
          {solved && (
            <div
              id="results-solved"
              role="tabpanel"
              hidden={tab !== 'solved'}
              className="min-h-0 flex-1 overflow-auto p-3"
            >
              {solved}
            </div>
          )}
          {testcase && (
            <div
              id="results-testcase"
              role="tabpanel"
              hidden={tab !== 'testcase'}
              className="flex min-h-0 flex-1 flex-col"
            >
              {testcase}
            </div>
          )}
          <div
            id="results-results"
            role={testcase ? 'tabpanel' : undefined}
            hidden={Boolean(testcase) && tab !== 'results'}
            className="min-h-0 flex-1 overflow-auto"
          >
            {children}
          </div>
        </section>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}

export function PracticePanes({
  problem,
  code,
  assistant,
  side,
  show,
}: {
  problem: ReactNode
  // the problem pane's tabs
  side: PaneSide
  code: ReactNode
  assistant?: ReactNode
  show?: { name: string; at: number }
}) {
  const panes = [
    { name: 'Problem', content: problem, side },
    { name: 'Code', content: code },
    ...(assistant ? [{ name: 'Assistant', content: assistant }] : []),
  ]
  return (
    <WorkspacePanes
      id={`practice-${panes.length}`}
      sizes={assistant ? [30, 40, 30] : [40, 60]}
      panes={panes}
      show={show}
    />
  )
}

type PhoneTab = { pane: string; selected: boolean; pick: () => void }

// Keep every pane mounted when the learner switches views on a narrow screen.
export function WorkspacePanes({
  id,
  sizes,
  panes,
  show,
}: {
  // names the widths the browser keeps
  id: string
  sizes: number[]
  panes: { name: string; content: ReactNode; side?: PaneSide }[]
  // a pane to switch to on a phone, each time `at` moves
  show?: { name: string; at: number }
}) {
  const desk = useMedia(DESK)
  const [active, setActive] = useState(panes[0].name)
  const [shown, setShown] = useState(show?.at)
  if (show && show.at !== shown) {
    setShown(show.at)
    setActive(show.name)
  }
  const row = useRef<HTMLDivElement>(null)
  const inner = panes.find(({ name }) => name === active)?.side?.active
  useMarkedInView(row, [desk, active, inner, panes.length], '0rem')
  if (desk)
    return (
      <Split id={id} sizes={sizes}>
        {panes.map(({ content }) => content)}
      </Split>
    )
  // a pane's own tabs join the row in its place. One that closes goes last, so
  // an opened submission never moves Code
  const all = panes.flatMap<PaneTab & PhoneTab>(({ name, side }) =>
    side
      ? side.tabs.map((tab) => ({
          ...tab,
          pane: name,
          selected: name === active && tab.id === side.active,
          pick: () => side.onSelect(tab.id),
        }))
      : [{ id: name, label: name, pane: name, selected: name === active, pick: () => {} }],
  )
  const tabs = [...all.filter((tab) => !tab.onClose), ...all.filter((tab) => tab.onClose)]
  return (
    <>
      <TabList ref={row} label="Workspace view" className="min-h-11 shrink-0 overflow-x-auto px-3 text-meta">
        {tabs.map((tab) => (
          <Tab
            key={tab.id}
            selected={tab.selected}
            onSelect={() => {
              setActive(tab.pane)
              tab.pick()
            }}
            controls={`pane-${tab.pane}`}
            tone={tab.tone}
            close={tab.onClose && { label: tab.closeLabel ?? '', onClose: tab.onClose }}
          >
            {tab.label}
          </Tab>
        ))}
      </TabList>
      <div className="min-h-0 flex-1 px-2 pb-2">
        {panes.map(({ name, content }) => (
          <div
            key={name}
            id={`pane-${name}`}
            role="tabpanel"
            className={cn('h-full', name !== active && 'hidden')}
          >
            {content}
          </div>
        ))}
      </div>
    </>
  )
}
