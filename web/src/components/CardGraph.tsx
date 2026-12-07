import {
  CARD_SUGGESTED,
  CARDS_NO_LINKS,
  graphCardLabel,
  CARDS_GRAPH_CAPTION,
  cardGraphLayout,
  graphLinks,
  OPEN_THE_CARD,
  pointedCards,
  pointedCounts,
  planCardGraph,
  type CardGraphLayout,
  type GraphArrow,
} from '@climb/core'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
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
  const graph = useMemo(() => cards.map((card) => ({ id: card.slug, name: card.name, parents: card.requires })), [cards])
  const plan = useMemo(() => planCardGraph(graph), [graph])
  const links = useMemo(() => graphLinks(graph), [graph])
  const { ref, width } = useWidth()
  const layout = useMemo(() => (width ? cardGraphLayout(plan, width) : null), [plan, width])
  const pointing = usePointing()
  const bySlug = new Map(cards.map((card) => [card.slug, card]))
  const pointed = pointing.id ? bySlug.get(pointing.id) : undefined
  const counts = pointed ? pointedCounts(problemsOf(pointed), links, pointed.slug) : ''
  const narrow = !!layout?.narrow
  return (
    // at a phone's width the bar's room is kept under the graph, so it never covers the last cards
    <div className={cn('space-y-section', narrow && 'pb-36')} onBlur={pointing.blur}>
      {/* the strip takes the caption's place at its height, so the graph stays put */}
      <div className={cn(!narrow && 'h-13')} {...pointing.keep}>
        {pointed && !narrow ? (
          <Strip card={pointed} counts={counts} />
        ) : (
          <p className="text-meta text-muted-foreground">{CARDS_GRAPH_CAPTION}</p>
        )}
      </div>
      <div ref={ref}>
        {layout && (
          <Drawing
            layout={layout}
            cards={bySlug}
            kept={pointing.id ? pointedCards(links, pointing.id) : null}
            pointed={pointing.id}
            point={pointing.card}
          />
        )}
      </div>
      {pointed && narrow && <Bar card={pointed} counts={counts} />}
    </div>
  )
}

const problemsOf = (card: CatalogueEntry) => card.rungs ?? card.status.ladder?.rungs ?? null

// A card is pointed at while the mouse is over it, a tap chose it, or it holds
// focus. Leaving it keeps the strip a moment, so the mouse can reach the
// strip's link. A tap on a card not chosen chooses it rather than opening it
function usePointing() {
  const [hovered, setHovered] = useState<string | null>(null)
  const [tapped, setTapped] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const timer = useRef<number>(undefined)
  const touch = useRef(false)
  const stay = () => window.clearTimeout(timer.current)
  const go = () => {
    stay()
    timer.current = window.setTimeout(() => setHovered(null), 250)
  }
  useEffect(() => stay, [])
  // a tap anywhere but a card or the bar lets the chosen card go
  useEffect(() => {
    if (!tapped) return
    const clear = (event: PointerEvent) => {
      if (!(event.target as Element).closest?.('[data-graph-card], [data-graph-bar]')) setTapped(null)
    }
    document.addEventListener('pointerdown', clear)
    return () => document.removeEventListener('pointerdown', clear)
  }, [tapped])
  return {
    id: hovered ?? tapped ?? focused,
    keep: { onPointerEnter: stay, onPointerLeave: go },
    card: (id: string) => ({
      onPointerDown: (event: ReactPointerEvent) => {
        touch.current = event.pointerType !== 'mouse'
      },
      onPointerEnter: (event: ReactPointerEvent) => {
        if (event.pointerType !== 'mouse') return
        stay()
        setHovered(id)
      },
      onPointerLeave: (event: ReactPointerEvent) => {
        if (event.pointerType === 'mouse') go()
      },
      onFocus: () => setFocused(id),
      onClick: (event: MouseEvent) => {
        if (!touch.current || tapped === id) return
        event.preventDefault()
        setTapped(id)
      },
    }),
    blur: (event: FocusEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null)
    },
  }
}

function Strip({ card, counts }: { card: CatalogueEntry; counts: string }) {
  return (
    <div className="flex h-full items-center gap-4 rounded-xl bg-card px-4">
      <p className="shrink-0 text-meta font-semibold">{card.name}</p>
      <p className="min-w-0 flex-1 truncate text-meta text-muted-foreground">{card.item.summary}</p>
      {counts && <p className="shrink-0 text-meta text-muted-foreground tabular-nums">{counts}</p>}
      <Link to={cardPath(card.slug)} className="shrink-0 text-meta font-semibold underline underline-offset-4">
        {OPEN_THE_CARD}
      </Link>
    </div>
  )
}

// the strip's reading at a phone's width, fixed to the foot of the screen
function Bar({ card, counts }: { card: CatalogueEntry; counts: string }) {
  return (
    <div
      data-graph-bar
      className="fixed inset-x-gutter bottom-4 z-10 space-y-1 rounded-xl border bg-card px-4 py-3 shadow-lg"
    >
      <p className="text-meta font-semibold">{card.name}</p>
      <p className="line-clamp-2 text-meta text-muted-foreground">{card.item.summary}</p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-meta text-muted-foreground tabular-nums">{counts}</p>
        <Link to={cardPath(card.slug)} className="text-meta font-semibold underline underline-offset-4">
          {OPEN_THE_CARD}
        </Link>
      </div>
    </div>
  )
}

function Drawing({
  layout,
  cards,
  kept,
  pointed,
  point,
}: {
  layout: CardGraphLayout
  cards: Map<string, CatalogueEntry>
  // the pointed card's lineage, every other card and arrow fading
  kept: Set<string> | null
  pointed: string | null
  point: ReturnType<typeof usePointing>['card']
}) {
  const marker = useId()
  const names = new Map([...cards.values()].map((card) => [card.slug, card.name]))
  const lit = (arrow: GraphArrow) => !kept || (kept.has(arrow.from) && kept.has(arrow.to))
  // the faded arrows first, so a kept arrow sharing a trunk is drawn over them
  const arrows = [...layout.arrows.filter((arrow) => !lit(arrow)), ...layout.arrows.filter(lit)]
  return (
    <div className="relative" style={{ width: layout.width, height: layout.height }}>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible text-outline">
        <defs>
          <marker id={marker} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" fill="context-stroke" />
          </marker>
        </defs>
        {arrows.map((arrow) => (
          <path
            key={`${arrow.from}>${arrow.to}`}
            d={arrowPath(arrow)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinejoin="round"
            markerEnd={`url(#${marker})`}
            className={cn('transition-opacity', !lit(arrow) && 'opacity-25')}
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
          card={cards.get(placed.id)!}
          names={names}
          faded={!!kept && !kept.has(placed.id)}
          pointed={pointed === placed.id}
          handlers={point(placed.id)}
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
  faded,
  pointed,
  handlers,
  style,
}: {
  card: CatalogueEntry
  names: Map<string, string>
  faded: boolean
  pointed: boolean
  handlers: ReturnType<ReturnType<typeof usePointing>['card']>
  style: CSSProperties
}) {
  const started = card.item.started
  const suggested = !started && card.suggestion_rank != null
  const buildsOn = [...new Set(card.requires)].flatMap((slug) => names.get(slug) ?? [])
  return (
    <Link
      to={cardPath(card.slug)}
      aria-label={graphCardLabel(card.name, started?.steps.current ?? null, suggested, buildsOn)}
      data-graph-card
      data-faded={faded || undefined}
      className={cn(
        'absolute flex flex-col justify-center rounded-lg border px-2 py-1 transition-opacity',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        started && 'bg-card',
        // a 2px edge drawn inside, so the name does not move
        pointed && 'border-foreground ring-1 ring-foreground ring-inset',
        faded && 'opacity-30',
      )}
      style={style}
      {...handlers}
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
