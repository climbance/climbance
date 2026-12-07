import {
  backLabel,
  problemFrom,
  PROBLEM_FALLBACK,
  OF,
  PROBLEM_RETIRED,
  PROBLEM_OPENING,
} from '@climb/core'
import { lazy } from 'react'
import { useParams, useSearchParams } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { BackLink } from '@/components/BackLink'
import { WorkspaceHeader } from '@/components/CodingWorkspace'
import { ProblemFacts } from '@/components/ProblemFacts'
import { fromPath } from '@/lib/paths'

// the editor is the bulk of the bundle, and a retired problem needs none
const SittingView = lazy(() =>
  import('@/components/SittingView').then((m) => ({ default: m.SittingView })),
)

// opening a problem serves its statement and mints nothing, so no press
// stands between the pick and the statement. A retired problem serves
// nothing and reads as its record. `?technique=` or `?card=` names the page
// the pick came from
export function ProblemPage() {
  const { problemId = '' } = useParams()
  const [search] = useSearchParams()
  const technique = search.get('technique')
  const slug = search.get('card')
  // the listing is the third page a pick comes from, beside a technique and a
  // card. It names no record of its own, and `?list=` carries its filters
  const listing = search.get('from') === 'problems' ? (search.get('list') ?? '') : null
  // read only where the pick came from a card: the sitting returns to it, and
  // the claim answers for that card's technique
  const card = useLoaded(
    (signal) =>
      slug === null
        ? Promise.resolve({ data: null })
        : api.GET('/api/cards/{slug}', { params: { path: { slug } }, signal }),
    slug === null ? 'no-card' : `card:${slug}`,
  )
  const picked = useLoaded(
    (signal) =>
      api.GET('/api/problems/{problem_id}', {
        params: { path: { problem_id: problemId } },
        signal,
      }),
    `problem:${problemId}`,
  )

  const served = picked.data !== undefined && !picked.data.retired
  const carded = slug === null || card.data !== undefined
  const from = problemFrom(
    slug === null ? null : { slug, title: card.data?.card.title ?? null },
    technique,
    listing,
  )
  // the claim answers for the card's own technique where a card offered it
  if (served && carded)
    return (
      <SittingView
        // the next rung's press opens another problem on this route
        key={`${problemId}:${search.get('assisted') ?? ''}`}
        problemId={problemId}
        drilled={card.data?.card.technique ?? technique}
        card={slug}
        from={from}
      />
    )

  return (
    <section className="flex flex-col">
      <WorkspaceHeader
        navigation={<BackLink to={fromPath(from)} label={backLabel(from)} />}
        title={picked.data?.title ?? PROBLEM_FALLBACK}
      />
      <div className="p-4">
        <Loaded of={OF.problem} state={picked}>
          {(picked) =>
            picked.retired ? (
              // a retired problem reads its facts as a served one does, then why
              // nothing is served: `web-app/pages/problems/problem/`
              <div className="space-y-stack">
                <ProblemFacts problemId={problemId} technique={technique} />
                <p className="text-meta text-muted-foreground">{PROBLEM_RETIRED}</p>
              </div>
            ) : (
              <p className="text-meta text-muted-foreground">{PROBLEM_OPENING}</p>
            )
          }
        </Loaded>
      </div>
    </section>
  )
}
