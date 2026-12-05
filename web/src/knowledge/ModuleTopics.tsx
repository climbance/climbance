import { foundationsTopics, MODULE_OPTIONAL_TOPICS, type Board, type Course } from '@climb/core'
import { useState } from 'react'
import { Link } from 'react-router'

import { SectionHeading } from '@/components/SectionHeading'
import { PageSection } from '@/components/PageSection'
import { Button } from '@/components/ui/button'
import { JumpMenu } from '@/components/JumpMenu'
import { placementPath, subtopicPath } from '@/knowledge/paths'
import { StudyLink } from '@/knowledge/StudyLink'

type Topic = ReturnType<typeof foundationsTopics>[number]

type Props = {
  b: Board
  c: Course
  fromBoard: boolean
}

export function ModuleTopics({ b, c, fromBoard }: Props) {
  const [expanded, setExpanded] = useState(false)
  const topics = foundationsTopics(b, c)
  const core = topics.filter((topic) => !topic.optional)
  const optional = topics.filter((topic) => topic.optional)
  const visible = expanded ? [...core, ...optional] : core

  function renderTopic(topic: Topic) {
    const scope = { course: c.slug, topic: topic.slug, sub: null }
    return (
      <section key={topic.slug} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={topic.slug} tabIndex={-1} className="scroll-mt-20 text-heading font-semibold">{topic.title}</h3>
          <div className="flex items-center gap-1">
            <StudyLink scope={scope} title={topic.title} />
            {topic.placeable && (
              <Button asChild variant="ghost" size="sm">
                <Link to={placementPath(c.slug, topic.slug)}>Take placement test</Link>
              </Button>
            )}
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
                  {row.progress.passed} of {row.progress.total} passed
                </span>
              </Link>
              <StudyLink scope={{ ...scope, sub: row.sub }} title={row.title} />
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <section className="space-y-section">
      <div className={`flex items-center justify-between gap-2 ${visible.length >= 5 ? 'sticky top-0 z-10 border-b bg-background py-2' : ''}`}>
        <SectionHeading title="Topics" count={topics.length} />
        {visible.length >= 5 && <JumpMenu label="Jump to topic" items={visible.map((topic) => ({ id: topic.slug, label: topic.title }))} />}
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
