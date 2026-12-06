import { AI_ENGINEERING_MENU, RESULTS, TESTCASE } from '@climb/core'
import { Code2, FileText, X } from 'lucide-react'
import { Children, Fragment, isValidElement, useState, type ReactNode } from 'react'
import { useDefaultLayout } from 'react-resizable-panels'
import { Link } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { useMedia } from '@/lib/media'
import { cn } from '@/lib/utils'

// Tailwind's lg: under it the panes stack or switch, and nothing resizes
const DESK = '(min-width: 64rem)'

// a sitting's one toolbar, in place of the main navigation: the way back and
// the title at the left, the sitting's own controls, the scheme and the
// account at the right. `web-app/pages/shell/README.md`
export function WorkspaceHeader({
  navigation,
  title,
  actions,
}: {
  navigation: ReactNode
  title?: string
  actions?: ReactNode
}) {
  return (
    <header className="sticky top-0 z-10 shrink-0 bg-background px-4">
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2">
        {/* the wordmark's dot, alone: the sitting needs the room */}
        {title && (
          <Link
            to={AI_ENGINEERING_MENU[0].href}
            aria-label="Climbance"
            className="flex size-6 items-center justify-center"
          >
            <span aria-hidden className="size-2.5 rounded-full bg-brand" />
          </Link>
        )}
        {navigation}
        {title && <h1 className="min-w-0 truncate text-body font-semibold">{title}</h1>}
        <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
          {actions}
          {actions && <span aria-hidden className="mx-1 hidden h-6 w-px bg-border sm:block" />}
          <ThemeToggle />
          <AccountMenu />
        </div>
      </div>
    </header>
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
          'h-10 shrink-0 items-center gap-2 border-b px-3 text-meta font-medium',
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
  // the colour of a submission's verdict, on its label
  className?: string
  onClose?: () => void
  closeLabel?: string
}

// a pane whose strip holds tabs rather than one name: the problem beside its
// submissions, each opened submission a tab that closes
export function TabbedPane({
  label,
  tabs,
  active,
  onSelect,
  children,
}: {
  label: string
  tabs: PaneTab[]
  active: string
  onSelect: (id: string) => void
  children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card"
    >
      <div
        role="tablist"
        aria-label={label}
        className="flex h-10 shrink-0 items-stretch gap-1 overflow-x-auto border-b px-2 text-meta font-medium"
      >
        {tabs.map((tab) => (
          <div
            key={tab.id}
            className={cn(
              'flex shrink-0 items-center border-b-2 border-transparent',
              tab.id === active && 'border-primary',
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab.id === active}
              onClick={() => onSelect(tab.id)}
              className={cn(
                'flex h-full items-center gap-2 px-2 text-muted-foreground aria-selected:text-foreground [&>svg]:size-4',
                tab.className,
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
            {tab.onClose && (
              <button
                type="button"
                aria-label={tab.closeLabel}
                onClick={tab.onClose}
                className="mr-1 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-auto p-4">
        {children}
      </div>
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
                'hover:before:bg-primary/50 focus-visible:ring-0 focus-visible:before:bg-primary data-[separator=active]:before:bg-primary',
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

// the panels under the toolbar. On a desk they sit side by side and resize;
// on a phone they stack and the page scrolls. A pane the caller did not build
// is given one under its label
export function WorkspaceColumns({ labels, children }: { labels: string[]; children: ReactNode }) {
  const desk = useMedia(DESK)
  const panes = Children.toArray(children).map((child, index) =>
    isValidElement(child) && child.type === WorkspaceEditor ? (
      child
    ) : (
      <WorkspacePane key={index} label={labels[index]} icon={<FileText />}>
        {child}
      </WorkspacePane>
    ),
  )
  if (desk)
    return (
      <Split id={`columns-${panes.length}`} sizes={panes.length === 3 ? [30, 40, 30] : [40, 60]}>
        {panes}
      </Split>
    )
  return <div className="flex flex-col gap-2 px-2 pb-2">{panes}</div>
}

// the editor flush in its pane, and the presses under it
export function WorkspaceEditor({
  editor,
  footer,
  children,
}: {
  editor: ReactNode
  footer?: ReactNode
  children?: ReactNode
}) {
  return (
    <WorkspacePane label="Code" icon={<Code2 />} flush footer={footer}>
      <div className="flex h-full min-h-96 flex-col lg:min-h-0">
        <div className="min-h-48 flex-1">{editor}</div>
        {children && (
          <div className="max-h-[45%] shrink-0 space-y-stack overflow-auto border-t p-4">
            {children}
          </div>
        )}
      </div>
    </WorkspacePane>
  )
}

export type ResultsTab = 'testcase' | 'results'

// the editor over its results, the line between them dragged as the gap
// between panes is, and the height kept with the widths. A sitting that runs
// its own cases adds a Testcase tab beside the results
export function EditorWithResults({
  editor,
  status,
  testcase,
  tab = 'results',
  onTab,
  children,
}: {
  editor: ReactNode
  // the last result's one line, beside the strip's name
  status?: ReactNode
  testcase?: ReactNode
  tab?: ResultsTab
  onTab?: (tab: ResultsTab) => void
  children: ReactNode
}) {
  const layout = useDefaultLayout({ id: 'workspace-results', storage: localStorage })
  const tabs: [ResultsTab, string][] = [
    ['testcase', TESTCASE],
    ['results', RESULTS],
  ]
  return (
    <ResizablePanelGroup
      id="workspace-results"
      orientation="vertical"
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={layout.onLayoutChanged}
    >
      <ResizablePanel id="editor" defaultSize="65" minSize="20">
        {editor}
      </ResizablePanel>
      <ResizableHandle className="bg-border transition-colors after:h-2 hover:bg-primary/50 focus-visible:bg-primary focus-visible:ring-0 data-[separator=active]:bg-primary" />
      <ResizablePanel id="results" defaultSize="35" minSize="10">
        <section aria-label={RESULTS} className="flex h-full min-h-0 flex-col">
          <div className="flex h-9 shrink-0 items-center gap-2 border-b px-3 text-meta">
            {testcase ? (
              <div role="tablist" aria-label={RESULTS} className="flex h-full items-stretch gap-3">
                {tabs.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    aria-controls={`results-${id}`}
                    onClick={() => onTab?.(id)}
                    className="border-b-2 border-transparent font-medium text-muted-foreground aria-selected:border-primary aria-selected:text-foreground"
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <h2 className="font-medium">{RESULTS}</h2>
            )}
            {status && <div className="ml-auto min-w-0 truncate">{status}</div>}
          </div>
          {testcase && (
            <div
              id="results-testcase"
              role="tabpanel"
              hidden={tab !== 'testcase'}
              className="min-h-0 flex-1 overflow-auto p-4"
            >
              {testcase}
            </div>
          )}
          <div
            id="results-results"
            role={testcase ? 'tabpanel' : undefined}
            hidden={Boolean(testcase) && tab !== 'results'}
            className="min-h-0 flex-1 space-y-stack overflow-auto p-4"
          >
            {children}
          </div>
        </section>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}

// Keep every pane mounted when the learner switches views on a narrow screen.
export function PracticePanes({
  problem,
  code,
  assistant,
  show,
}: {
  problem: ReactNode
  code: ReactNode
  assistant?: ReactNode
  // a pane to switch to on a phone, each time `at` moves
  show?: { name: string; at: number }
}) {
  const desk = useMedia(DESK)
  const [active, setActive] = useState('Problem')
  const [shown, setShown] = useState(show?.at)
  if (show && show.at !== shown) {
    setShown(show.at)
    setActive(show.name)
  }
  const panes = [
    { name: 'Problem', content: problem },
    { name: 'Code', content: code },
    ...(assistant ? [{ name: 'Assistant', content: assistant }] : []),
  ]
  if (desk)
    return (
      <Split id={`practice-${panes.length}`} sizes={assistant ? [30, 40, 30] : [40, 60]}>
        {panes.map(({ content }) => content)}
      </Split>
    )
  return (
    <>
      <div role="group" aria-label="Workspace view" className="flex px-3">
        {panes.map(({ name }) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === active}
            aria-controls={`pane-${name}`}
            onClick={() => setActive(name)}
            className="min-h-11 border-b-2 border-transparent px-4 text-meta font-medium aria-pressed:border-primary aria-pressed:text-primary"
          >
            {name}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 px-2 pb-2">
        {panes.map(({ name, content }) => (
          <div key={name} id={`pane-${name}`} className={cn('h-full', name !== active && 'hidden')}>
            {content}
          </div>
        ))}
      </div>
    </>
  )
}
