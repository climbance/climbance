import { useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'

import {
  BACK_KNOWLEDGE,
  QUESTIONS_PASSED,
  topicTitle,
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
import { CardList } from '@/components/CardList'
import { Rail } from '@/components/PageFrame'
import { Panel, Stat } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { StudyLink } from '@/knowledge/StudyLink'
import { catalogueEntries, catalogueNames } from '@/lib/cardCatalogue'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'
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
  const { catalog, board } = useLearner()
  // the cards add to the page, so a failed list reads as none
  const listed = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')
  const [now] = useState(() => Date.now())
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
        note={c && page?.view && topicTitle(c, page.view.topic)}
      />
      <Loaded
        of={OF.subtopic}
        state={loadedFrom(k, page)}
        blank={SUBTOPIC_MISSING}
        blankWhen={(one) => !one.view}
      >
        {({ c, view, b }) => {
          if (!c || !view) return null
          const catalogue = catalogueEntries(listed.data ?? [], now)
          const cards = subtopicCards(c, sub, catalogue)
          const { passed, total } = view.progress
          const study = (
            <Panel>
              <Stat value={`${passed}/${total}`} label={QUESTIONS_PASSED} />
              <ProgressBar value={passed} total={total} label={QUESTIONS_PASSED} />
              <StudyLink primary scope={{ course: c.slug, topic: view.topic, sub }} title={view.title} />
            </Panel>
          )
          return (
            <div className="space-y-section">
              {view.lessons.length || cards.length ? <Rail>{study}</Rail> : study}
              {view.lessons.length > 0 && (
                <section className="space-y-stack">
                  <SectionHeading title={SUBTOPIC_LESSONS} count={view.lessons.length} />
                  <PickPanel>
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
                  </PickPanel>
                </section>
              )}
              {cards.length > 0 && (
                <section className="space-y-stack">
                  <SectionHeading title={SUBTOPIC_CARDS} count={cards.length} />
                  <CardList cards={cards} names={catalogueNames(catalogue)} />
                </section>
              )}
            </div>
          )
        }}
      </Loaded>
    </section>
  )
}
