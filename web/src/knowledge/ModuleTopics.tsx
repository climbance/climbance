import {
  ALL_PASSED,
  dueShort,
  MODULE_OPTIONAL_TOPICS,
  NEXT_TAG,
  passedShare,
  placementOpen,
  topicSections,
  type Board,
  type Course,
  type SubRow,
  type TopicSection,
} from '@climb/core'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { ItemRow } from '@/components/ItemRow'
import { JumpMenu } from '@/components/JumpMenu'
import { PageSection } from '@/components/PageSection'
import { PickPanel } from '@/components/PickRow'
import { Tag } from '@/components/Tag'
import { Button } from '@/components/ui/button'
import { placementPath, subtopicPath } from '@/knowledge/paths'
import { StudyLink } from '@/knowledge/StudyLink'

type Props = {
  b: Board
  c: Course
  now: number
  fromBoard: boolean
}

// a module's topics, each a section of its subtopics' rows:
// `web-app/pages/knowledge/module/`
export function ModuleTopics({ b, c, now, fromBoard }: Props) {
  const [expanded, setExpanded] = useState(false)
  const topics = topicSections(b, c, now)
  const core = topics.filter((topic) => !topic.optional)
  const optional = topics.filter((topic) => topic.optional)
  const visible = expanded ? [...core, ...optional] : core

  function renderTopic(topic: TopicSection) {
    const scope = { course: c.slug, topic: topic.slug, sub: null }
    return (
      <section key={topic.slug} className="space-y-2">
        {/* the share and the press stay at the top right, and go under the title on a phone */}
        <div className="flex flex-col gap-x-4 gap-y-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h3 id={topic.slug} tabIndex={-1} className="min-w-0 scroll-mt-20 text-heading font-semibold">
            {topic.title}
          </h3>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-meta text-muted-foreground tabular-nums">
              {passedShare(topic.passed, topic.total)}
            </span>
            <StudyLink scope={scope} title={topic.title} />
            {placementOpen(b, c.slug, topic.slug) && (
              <Button asChild variant="ghost" size="sm">
                <Link to={placementPath(c.slug, topic.slug)}>Take placement test</Link>
              </Button>
            )}
          </div>
        </div>
        <PickPanel>
          {topic.rows.map((row) => (
            <SubtopicRow key={row.sub} c={c} row={row} fromBoard={fromBoard} />
          ))}
        </PickPanel>
      </section>
    )
  }

  return (
    <section className="space-y-section">
      {visible.length >= 5 && (
        <div className="sticky top-0 z-10 flex justify-end border-b bg-background py-2">
          <JumpMenu label="Jump to topic" items={visible.map((topic) => ({ id: topic.slug, label: topic.title }))} />
        </div>
      )}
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

function SubtopicRow({ c, row, fromBoard }: { c: Course; row: SubRow; fromBoard: boolean }) {
  return (
    <ItemRow
      to={{ pathname: subtopicPath(c.slug, row.sub), search: fromBoard ? '?from=board' : '' }}
      title={row.title}
      badge={row.next && <Tag>{NEXT_TAG}</Tag>}
      top={
        <span className="inline-flex items-center gap-1.5">
          {row.allPassed && (
            <Check role="img" aria-label={ALL_PASSED} className="size-4 text-verdict-passed">
              <title>{ALL_PASSED}</title>
            </Check>
          )}
          {passedShare(row.passed, row.total)}
        </span>
      }
      line={row.lessons}
      bottom={row.due > 0 ? dueShort(row.due) : null}
    />
  )
}
