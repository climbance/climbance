import { AI_ENGINEERING_MENU } from '@climb/core'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { ThemeToggle } from '@/components/ThemeToggle'
import { cn } from '@/lib/utils'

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
    <header className="sticky top-0 z-10 shrink-0 border-b bg-background px-4">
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

// the panels under the toolbar. On a desk they fill the window and each
// scrolls on its own; on a phone they stack and the page scrolls
export function WorkspaceColumns({
  children,
  assisted = false,
}: {
  children: ReactNode
  assisted?: boolean
}) {
  return (
    <div
      className={cn(
        'grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2 lg:divide-x',
        'lg:*:min-h-0 lg:*:overflow-y-auto *:p-4',
        assisted && 'xl:grid-cols-3',
      )}
    >
      {children}
    </div>
  )
}

export function WorkspaceEditor({ editor, children }: { editor: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-stack lg:h-full">
      <div className="min-h-96 flex-1 lg:min-h-48">{editor}</div>
      {children}
    </section>
  )
}

// Keep every pane mounted when the learner switches views on a narrow screen.
export function PracticePanes({
  problem,
  code,
  assistant,
}: {
  problem: ReactNode
  code: ReactNode
  assistant?: ReactNode
}) {
  const [active, setActive] = useState('Problem')
  const panes = [
    { name: 'Problem', content: problem },
    { name: 'Code', content: code },
    ...(assistant ? [{ name: 'Assistant', content: assistant }] : []),
  ]
  return (
    <>
      <div role="group" aria-label="Workspace view" className="flex border-b px-3 lg:hidden">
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
      <div
        className={cn(
          'grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] lg:divide-x',
          assistant ? 'lg:grid-cols-[3fr_4fr_3fr]' : 'lg:grid-cols-[2fr_3fr]',
        )}
      >
        {panes.map(({ name, content }) => (
          <section
            key={name}
            id={`pane-${name}`}
            aria-label={name}
            className={cn(
              'min-h-0 min-w-0 overflow-auto p-3 sm:p-4',
              name !== active && 'hidden lg:block',
            )}
          >
            {content}
          </section>
        ))}
      </div>
    </>
  )
}
