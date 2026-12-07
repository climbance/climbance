import {
  CARDS_NO_LINKS,
  CARDS_GRAPH_CAPTION,
  cardGraphLayout,
  planCardGraph,
  type CardGraphLayout,
  type GraphArrow,
} from '@climb/core'
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { CatalogueEntry } from '@/lib/cardCatalogue'
import { SectionHeading } from '@/components/SectionHeading'
import { cardPath } from '@/lib/paths'
import { cn } from '@/lib/utils'

// the Cards page's graph view: `web-app/pages/cards/cards/graph.md`

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

// a hyphenated word stays on one line, so "0-1" and "Bellman-Ford" never split
function Name({ text }: { text: string }) {
  return text.split(' ').map((word, i) => (
    <span key={i}>
      {i > 0 && ' '}
      {word.includes('-') ? <span className="whitespace-nowrap">{word}</span> : word}
    </span>
  ))
}

function arrowPath(arrow: GraphArrow) {
  return arrow.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')
}

export function CardGraph({ cards }: { cards: CatalogueEntry[] }) {
  const plan = useMemo(
    () => planCardGraph(cards.map((card) => ({ id: card.slug, name: card.name, parents: card.requires }))),
    [cards],
  )
  const { ref, width } = useWidth()
  const layout = useMemo(() => (width ? cardGraphLayout(plan, width) : null), [plan, width])
  return (
    <div className="space-y-section">
      <p className="text-meta text-muted-foreground">{CARDS_GRAPH_CAPTION}</p>
      <div ref={ref}>{layout && <Drawing layout={layout} cards={cards} />}</div>
    </div>
  )
}

function Drawing({ layout, cards }: { layout: CardGraphLayout; cards: CatalogueEntry[] }) {
  const marker = useId()
  const bySlug = new Map(cards.map((card) => [card.slug, card]))
  return (
    <div className="relative" style={{ width: layout.width, height: layout.height }}>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible text-outline">
        <defs>
          <marker id={marker} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" fill="context-stroke" />
          </marker>
        </defs>
        {layout.arrows.map((arrow) => (
          <path
            key={`${arrow.from}>${arrow.to}`}
            d={arrowPath(arrow)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinejoin="round"
            markerEnd={`url(#${marker})`}
          />
        ))}
      </svg>
      {layout.unlinkedTop !== null && (
        <div className="absolute inset-x-0" style={{ top: layout.unlinkedTop }}>
          <SectionHeading title={CARDS_NO_LINKS} count={layout.cards.length - layout.cardsLinked} />
        </div>
      )}
      {layout.cards.map((placed) => {
        const card = bySlug.get(placed.id)!
        return (
          <Link
            key={placed.id}
            to={cardPath(placed.id)}
            className={cn(
              'absolute flex flex-col justify-center rounded-lg border px-2.5 py-1.5 text-meta leading-tight font-semibold',
              'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
            )}
            style={{ left: placed.x, top: placed.y, width: layout.cardW, height: layout.cardH }}
          >
            <span className="line-clamp-3">
              <Name text={card.name} />
            </span>
          </Link>
        )
      })}
    </div>
  )
}
