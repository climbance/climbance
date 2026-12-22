import { useState } from 'react'
import { useParams } from 'react-router'

import {
  techniqueCards,
  techniqueLabel,
  techniqueLesson,
  TECHNIQUE_CARDS,
  TECHNIQUE_LESSON,
  OF,
  TECHNIQUE_NONE,
  TECHNIQUE_PROBLEMS,
  techniqueProblemRows,
} from '@climb/core'

import { api, candidates } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardList } from '@/components/CardList'
import { catalogueEntries, catalogueNames } from '@/lib/cardCatalogue'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'
import { ListedProblems } from '@/components/ProblemRow'
import { useListScroll } from '@/lib/listScroll'
import { SectionHeading } from '@/components/SectionHeading'
import { useLearner } from '@/knowledge/learner'
import { lessonPath } from '@/knowledge/paths'

export function TechniquePage() {
  const { technique = '' } = useParams()
  const { catalog } = useLearner()
  const lesson = techniqueLesson(catalog?.courses ?? [], technique)
  const rows = useLoaded((signal) => candidates(technique, signal), `candidates:${technique}`)
  // the technique's cards, read as the cards list reads them: a card is offered,
  // and no sitting requires one
  const taught = useLoaded(
    (signal) =>
      api.GET('/api/techniques/{technique}/cards', { params: { path: { technique } }, signal }),
    `technique-cards:${technique}`,
  )
  const listed = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')
  const [now] = useState(() => Date.now())
  useListScroll(!!listed.data && !!taught.data && !!rows.data)
  const entries = catalogueEntries(listed.data ?? [], now)
  const cards = techniqueCards(entries, taught.data ?? [])

  return (
    <section className="space-y-section">
      <PageHeader title={techniqueLabel(technique)} />
      {lesson && (
        <section className="space-y-stack">
          <SectionHeading title={TECHNIQUE_LESSON} />
          <PickPanel>
            <PickRow to={lessonPath('algo', lesson.slug)} title={lesson.title} stats={[]} />
          </PickPanel>
        </section>
      )}
      {cards.length > 0 && (
        <section className="space-y-stack">
          <SectionHeading title={TECHNIQUE_CARDS} count={cards.length} />
          <CardList cards={cards} names={catalogueNames(entries)} />
        </section>
      )}
      <Loaded of={OF.technique} state={rows} blank={TECHNIQUE_NONE}>
        {(rows) => (
          <div className="space-y-stack">
            {/* no statement in the list: the clock starts when it is served */}
            <SectionHeading title={TECHNIQUE_PROBLEMS} count={rows.length} />
            {/* the listing's rows: `web-app/pages/practice/technique/` */}
            <ListedProblems
              rows={techniqueProblemRows(rows)}
              to={(slug) => `/algorithms/problems/${encodeURIComponent(slug)}?${new URLSearchParams({ technique })}`}
            />
          </div>
        )}
      </Loaded>
    </section>
  )
}
