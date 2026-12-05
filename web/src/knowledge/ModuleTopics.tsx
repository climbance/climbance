import { aimedAt, foundationsTopics, MODULE_FOCUSED, MODULE_OPTIONAL_TOPICS, type Board, type Course, type Focus } from '@climb/core'
import { ChevronDown, MoreHorizontal } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'

import { PageSection } from '@/components/PageSection'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { placementPath, subtopicPath } from '@/knowledge/paths'
import type { Scope } from '@/knowledge/StartSheet'

type Topic = ReturnType<typeof foundationsTopics>[number]

function JumpToTopic({ topics }: { topics: Topic[] }) {
  const destination = useRef<string | null>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">Jump to topic <ChevronDown /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max max-w-[85vw]" onCloseAutoFocus={(event) => {
        const heading = destination.current && document.getElementById(destination.current)
        destination.current = null
        if (heading) {
          event.preventDefault()
          heading.focus({ preventScroll: true })
          heading.scrollIntoView({ block: 'start' })
        }
      }}>
        {topics.map((topic) => (
          <DropdownMenuItem key={topic.slug} onSelect={() => { destination.current = topic.slug }}>
            {topic.title}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type Props = {
  b: Board
  c: Course
  fromBoard: boolean
  focus: Focus | null
  onStart: (scope: Scope) => void
  onFocus: (focus: Focus) => void
}

export function ModuleTopics({ b, c, focus, fromBoard, onStart, onFocus }: Props) {
  const [expanded, setExpanded] = useState(false)
  const topics = foundationsTopics(b, c)
  const core = topics.filter((topic) => !topic.optional)
  const optional = topics.filter((topic) => topic.optional)
  const visible = expanded ? [...core, ...optional] : core

  function renderTopic(topic: Topic) {
    const scope = { course: c.slug, topic: topic.slug, sub: null }
    const focused = aimedAt(focus, c.slug, topic.slug, null)
    return (
      <section key={topic.slug} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={topic.slug} tabIndex={-1} className="scroll-mt-20 text-heading font-semibold">{topic.title}</h3>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" aria-label={`Study topic: ${topic.title}`} onClick={() => onStart(scope)}>
              Study topic
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Options for ${topic.title}`}><MoreHorizontal /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-max">
                <DropdownMenuItem disabled={focused} onSelect={() => onFocus(scope)}>
                  {focused ? MODULE_FOCUSED : 'Set focus'}
                </DropdownMenuItem>
                {topic.placeable && <DropdownMenuItem asChild>
                  <Link to={placementPath(c.slug, topic.slug)}>Take placement test</Link>
                </DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <p className="text-meta text-muted-foreground">{topic.progress.passed} of {topic.progress.total} passed</p>
        <ul className="divide-y divide-border rounded-lg bg-card">
          {topic.rows.map((row) => (
            <li key={row.sub} className="flex items-center gap-2 pr-2 first:rounded-t-lg last:rounded-b-lg">
              <Link to={{ pathname: subtopicPath(c.slug, row.sub), search: fromBoard ? '?from=board' : '' }}
                className="group flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-l-[inherit] px-4 py-3 hover:bg-accent">
                <span className="font-semibold group-hover:underline">{row.title}</span>
                <span className="text-meta text-muted-foreground">
                  {aimedAt(focus, c.slug, topic.slug, row.sub) && `${MODULE_FOCUSED} · `}
                  {row.progress.passed} of {row.progress.total} passed
                </span>
              </Link>
              <Button variant="ghost" size="sm" className="min-h-11" aria-label={`Study ${row.title}`}
                onClick={() => onStart({ ...scope, sub: row.sub })}>Study</Button>
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <section className="space-y-section">
      <div className={`flex items-center justify-between gap-2 ${visible.length >= 5 ? 'sticky top-0 z-10 border-b bg-background py-2' : ''}`}>
        <h2 className="text-headline">Topics</h2>
        {visible.length >= 5 && <JumpToTopic topics={visible} />}
      </div>
      {core.map(renderTopic)}
      {optional.length > 0 && (
        <PageSection id="optional-topics-section" title={MODULE_OPTIONAL_TOPICS} body="bare"
          closed={!expanded} onToggle={() => setExpanded(!expanded)}>
          <div className="space-y-section">{optional.map(renderTopic)}</div>
        </PageSection>
      )}
    </section>
  )
}
