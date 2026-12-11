import { techniqueLabel } from '@climb/core'
import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { api, type Picked } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Tag } from '@/components/Tag'
import { problemFacts } from '@/lib/format'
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
              className="inline-block rounded-sm py-1 underline decoration-border underline-offset-4 hover:decoration-current pointer-coarse:py-3"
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
  problem,
  technique,
  footer,
  children,
}: {
  problem: Picked
  technique: string | null
  children?: ReactNode
  // a press under the rule, beside the disclosure: the retirement request
  footer?: ReactNode
}) {
  const cards = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')

  const facts = problemFacts(problem, cards.data ?? [], technique)
  const related = problem.techniques.length > 0 || facts.cardsLabel !== null

  return (
    <>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Tag>{facts.difficulty}</Tag>
        <span className="text-meta text-muted-foreground">{facts.tried}</span>
      </p>
      {children}
      {(related || footer) && (
        <div className="space-y-1 border-t pt-2">
          {related && (
            <details className="group/related text-meta">
              <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 py-2 font-medium [&::-webkit-details-marker]:hidden">
                <ChevronDown
                  aria-hidden
                  className="size-4 -rotate-90 group-open/related:rotate-0"
                />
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
                  links={facts.cards.map((card) => ({
                    title: card.title,
                    to: cardPath(card.slug),
                  }))}
                />
              </div>
            </details>
          )}
          {footer}
        </div>
      )}
    </>
  )
}
