import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Tag } from '@/components/Tag'
import { problemFacts, techniqueLabel } from '@/lib/format'
import { cardPath, fromPath } from '@/lib/paths'

function RelatedLinks({ label, links }: { label: string; links: { title: string; to: string }[] }) {
  if (!links.length) return null
  return (
    <>
      <span className="py-1 text-muted-foreground pointer-coarse:py-3">{label}</span>
      <ul aria-label={label} className="flex min-w-0 flex-wrap gap-x-3">
        {links.map(({ title, to }) => (
          <li key={to}>
            <Link
              to={to}
              className="inline-block rounded-sm py-1 underline decoration-border underline-offset-4 hover:text-primary hover:decoration-current pointer-coarse:py-3"
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

// `technique` narrows the cards to the one the pick came from
export function ProblemFacts({
  problemId,
  technique,
  submissions = 0,
  children,
}: {
  problemId: string
  technique: string | null
  // bumped per submission, so the counts follow the verdict
  submissions?: number
  children?: ReactNode
}) {
  const picked = useLoaded(
    (signal) =>
      api.GET('/api/problems/{problem_id}', {
        params: { path: { problem_id: problemId } },
        signal,
      }),
    `problem:${problemId}`,
    submissions,
  )
  const cards = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')

  // The statement remains readable while the optional facts load.
  const problem = picked.data
  if (!problem) return children ?? null
  const facts = problemFacts(problem, cards.data ?? [], technique)

  return (
    <>
      <Tag>{facts.difficulty}</Tag>
      {children}
      <p className="text-meta text-muted-foreground">{facts.tried}</p>
      {(problem.techniques.length > 0 || facts.cardsLabel) && (
        <details className="group/related text-meta">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 py-2 font-medium [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden className="size-4 -rotate-90 group-open/related:rotate-0" />
            Techniques and cards
          </summary>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 ps-5">
            <RelatedLinks
              label="Techniques"
              links={problem.techniques.map((name) => ({
                title: techniqueLabel(name),
                to: fromPath({ kind: 'technique', technique: name }),
              }))}
            />
            <RelatedLinks
              label="Cards"
              links={facts.cards.map((card) => ({ title: card.title, to: cardPath(card.slug) }))}
            />
          </div>
        </details>
      )}
    </>
  )
}
