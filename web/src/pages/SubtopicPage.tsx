import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import {
  aimFocus, aimedAt, BACK_KNOWLEDGE, MODULE_FOCUSED, newRecord,
  knowledgeModuleSlug,
  lessonRow,
  lessonStats,
  OF,
  SUBTOPIC_CARDS,
  SUBTOPIC_LESSONS,
  SUBTOPIC_MISSING,
  subtopicCards,
  subtopicView,
} from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/PageHeader'
import { PickList, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { lessonPath, modulePath } from '@/knowledge/paths'

// A subtopic's Foundations progress, lessons, and related cards.
export function SubtopicPage() {
  const { module: segment = '', sub = '' } = useParams()
  const module = knowledgeModuleSlug(segment)
  const [params] = useSearchParams()
  const fromBoard = params.get('from') === 'board'
  const k = useKnowledge()
  const { catalog, board, focus } = useLearner()
  // the cards add to the page, so a failed list reads as none
  const listed = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')
  const page = useMemo(() => {
    const c = catalog?.courses.find((one) => one.slug === module)
    const b = board(null)
    if (!catalog || !b) return undefined
    return { c, view: c ? subtopicView(b, c, sub) : null, b }
  }, [catalog, board, module, sub])
  const c = page?.c

  return (
    <section className="space-y-section">
      <PageHeader
        breadcrumbs={[
          fromBoard ? { href: '/algorithms', label: 'Algorithms overview' } : { href: '/knowledge', label: BACK_KNOWLEDGE },
          { href: modulePath(module, fromBoard ? 'board' : undefined), label: c?.title ?? module },
        ]}
        title={page?.view?.title ?? sub}
      />
      <Loaded
        of={OF.subtopic}
        state={loadedFrom(k, page)}
        blank={SUBTOPIC_MISSING}
        blankWhen={(one) => !one.view}
      >
        {({ c, view, b }) => {
          if (!c || !view) return null
          const cards = subtopicCards(c, sub, listed.data ?? [])
          const target = { course: module, topic: view.topic, sub }
          const focused = aimedAt(focus, module, view.topic, sub)
          return (
            <div className="space-y-section">
              <div className="flex flex-wrap items-center gap-4">
                <p className="text-meta">{view.progress}</p>
                <Button variant="outline" size="sm" disabled={focused}
                  onClick={() => void k.add('focus', newRecord.focus(aimFocus(focus, target)))}>
                  {focused ? MODULE_FOCUSED : 'Set focus'}
                </Button>
              </div>
              {view.lessons.length > 0 && (
                <section className="space-y-stack">
                  <SectionHeading title={SUBTOPIC_LESSONS} count={view.lessons.length} />
                  <PickList>
                    {view.lessons.map((x) => {
                      const row = lessonRow(b, c, x)
                      return (
                        <PickRow
                          key={x.slug}
                          to={lessonPath(c.slug, x.slug)}
                          title={x.title}
                          stats={lessonStats(row.status, row.minutes)}
                          dim={row.state === 'locked'}
                        />
                      )
                    })}
                  </PickList>
                </section>
              )}
              {cards.length > 0 && (
                <section className="space-y-1">
                  <SectionHeading sub title={SUBTOPIC_CARDS} />
                  <p className="flex flex-wrap gap-x-4">
                    {cards.map((card) => (
                      <Link
                        key={card.slug}
                        to={`/algorithms/cards/${encodeURIComponent(card.slug)}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {card.title}
                      </Link>
                    ))}
                  </p>
                </section>
              )}
            </div>
          )
        }}
      </Loaded>
    </section>
  )
}
