import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function WorkspaceHeader({
  navigation,
  title,
  actions,
}: {
  navigation: ReactNode
  title: string
  actions?: ReactNode
}) {
  return (
    <header className="sticky top-0 z-10 -mx-gutter border-b bg-background px-gutter">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
        {navigation}
        <h1 className="min-w-0 break-words text-heading font-semibold">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-3 sm:ml-auto">{actions}</div>}
      </div>
    </header>
  )
}

export function WorkspaceColumns({
  children,
  assisted = false,
}: {
  children: ReactNode
  assisted?: boolean
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-gutter lg:grid-cols-2', assisted && 'xl:grid-cols-3')}>
      {children}
    </div>
  )
}

export function WorkspaceEditor({
  editor,
  children,
  sticky = true,
}: {
  editor: ReactNode
  children: ReactNode
  sticky?: boolean
}) {
  return (
    <section className={cn(
      'flex min-w-0 flex-col gap-stack',
      sticky && 'lg:sticky lg:top-6 lg:h-[calc(100vh-10rem)]',
    )}>
      <div className="min-h-96 flex-1 lg:min-h-48">{editor}</div>
      {children}
    </section>
  )
}
