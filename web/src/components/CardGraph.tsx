import {
  CARD_SUGGESTED,
  CARDS_NO_LINKS,
  graphCardLabel,
  CARDS_GRAPH_CAPTION,
  cardGraphLayout,
  planCardGraph,
  type CardGraphLayout,
  type GraphArrow,
} from '@climb/core'
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'

import type { CatalogueEntry } from '@/lib/cardCatalogue'
import { SectionHeading } from '@/components/SectionHeading'
import { StepMark } from '@/components/StepStrip'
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
  const names = new Map(cards.map((card) => [card.slug, card.name]))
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
      {layout.cards.map((placed) => (
        <GraphCardBox
          key={placed.id}
          card={bySlug.get(placed.id)!}
          names={names}
          style={{ left: placed.x, top: placed.y, width: layout.cardW, height: layout.cardH }}
        />
      ))}
    </div>
  )
}

// started cards are filled and show their step; the rest are outlines
function GraphCardBox({
  card,
  names,
  style,
}: {
  card: CatalogueEntry
  names: Map<string, string>
  style: CSSProperties
}) {
  const started = card.item.started
  const suggested = !started && card.suggestion_rank != null
  const buildsOn = [...new Set(card.requires)].flatMap((slug) => names.get(slug) ?? [])
  return (
    <Link
      to={cardPath(card.slug)}
      aria-label={graphCardLabel(card.name, started?.steps.current ?? null, suggested, buildsOn)}
      className={cn(
        'absolute flex flex-col justify-center rounded-lg border px-2 py-1',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        started && 'bg-card',
      )}
      style={style}
    >
      <span
        className={cn('text-meta leading-tight font-semibold', started || suggested ? 'line-clamp-2' : 'line-clamp-3')}
      >
        <Name text={card.name} />
      </span>
      {started && <StepMark view={started.steps} className="gap-1.5 pt-1 text-micro whitespace-nowrap" />}
      {suggested && <span className="text-meta text-muted-foreground">{CARD_SUGGESTED}</span>}
    </Link>
  )
}
