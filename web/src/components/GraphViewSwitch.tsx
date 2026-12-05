import { GRAPH_VIEW } from '@climb/core'
import { GitBranch, List } from 'lucide-react'
import { Link } from 'react-router'

type Props = {
  label: string
  listLabel: string
  listTo: string
  graphTo: string
  graph: boolean
}

export function GraphViewSwitch({ label, listLabel, listTo, graphTo, graph }: Props) {
  const views = [
    { title: listLabel, to: listTo, icon: List, current: !graph },
    { title: GRAPH_VIEW, to: graphTo, icon: GitBranch, current: graph },
  ]
  return (
    <nav aria-label={label} className="inline-flex rounded-full border border-[var(--md-sys-color-outline)]">
      {views.map(({ title, to, icon: Icon, current }) => (
        <Link key={to} to={to} aria-current={current ? 'page' : undefined}
          className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-medium whitespace-nowrap first:rounded-l-full last:rounded-r-full last:border-l last:border-inherit hover:bg-muted focus-visible:z-10 aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-secondary-foreground">
          <Icon aria-hidden className="size-4" />
          {title}
        </Link>
      ))}
    </nav>
  )
}
