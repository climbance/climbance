import { MAP_DIMS, MAP_FIT, ZOOM_IN, ZOOM_OUT } from '@climb/core'
import { Maximize, Minus, Plus } from 'lucide-react'
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { fitGraphColumns, type GraphDrawing } from '@/lib/graphLayout'
import { useMedia } from '@/lib/media'
import { cn } from '@/lib/utils'

type Props = GraphDrawing & {
  label: string
  selected?: string | null
  lit?: Set<string> | null
  onSelect?: (id: string | null) => void
  opening?: (viewport: { w: number; h: number }) => { left: number; top: number } | null
  controls?: ReactNode
}

export function GraphView(props: Props) {
  const { label, selected, lit, onSelect, opening, controls, width, height, nodes, paths, clusters } = props
  const desktop = useMedia('(min-width: 64rem)')
  const [availableWidth, setAvailableWidth] = useState(0)
  const drawing = useMemo(() => {
    const graph = { width, height, nodes, paths, clusters }
    return desktop ? fitGraphColumns(graph, availableWidth) : graph
  }, [desktop, availableWidth, width, height, nodes, paths, clusters])
  const box = useRef<HTMLDivElement>(null)
  const firstOpening = useRef(opening)
  const [mobileScale, setScale] = useState(1)
  const scale = desktop ? Math.min(1, (availableWidth || drawing.width) / Math.max(1, drawing.width)) : mobileScale
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const marker = useId()
  const active = hovered ?? focused
  const on = (id: string) => !lit || lit.has(id)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (desktop) {
      const measure = () => setAvailableWidth(el.clientWidth)
      measure()
      const observer = new ResizeObserver(measure)
      observer.observe(el)
      return () => observer.disconnect()
    }
    const scroll = firstOpening.current?.({ w: el.clientWidth, h: el.clientHeight })
    if (scroll) el.scrollTo(scroll)
  }, [desktop])

  function fit() {
    const el = box.current
    if (el) setScale(Math.min(1, el.clientWidth / Math.max(1, width), el.clientHeight / Math.max(1, height)))
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-1 empty:hidden">
        {controls}
        {!desktop && (<>
          <Button variant="ghost" size="icon-sm" aria-label={ZOOM_OUT} disabled={scale <= 0.25} onClick={() => setScale(Math.max(0.25, scale - 0.25))}><Minus /></Button>
          <Button variant="ghost" size="icon-sm" aria-label={ZOOM_IN} disabled={scale >= 2} onClick={() => setScale(Math.min(2, scale + 0.25))}><Plus /></Button>
          <Button variant="ghost" size="icon-sm" aria-label={MAP_FIT} onClick={fit}><Maximize /></Button>
        </>)}
      </div>
      <div ref={box} role="region" aria-label={label} tabIndex={desktop ? undefined : 0}
        className="rounded-xl border bg-muted/40 max-lg:h-[60vh] max-lg:overflow-auto"
        onClick={() => onSelect?.(null)}>
        <div className="relative mx-auto overflow-clip" style={{ width: drawing.width * scale, height: drawing.height * scale }}>
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: drawing.width, height: drawing.height, transform: `scale(${scale})` }}>
            {drawing.clusters?.map((c) => (
              <div key={c.topic} className={cn('absolute rounded-2xl border bg-background/80', !on(`cluster:${c.topic}`) && 'opacity-40')}
                style={{ left: c.x, top: c.y, width: c.w, height: c.h }}>
                <span className="block truncate px-4 py-1.5 text-meta font-semibold text-muted-foreground">{c.title}</span>
              </div>
            ))}
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
              <defs>
                <marker id={marker} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M0 0 L8 4 L0 8 Z" fill="context-stroke" />
                </marker>
              </defs>
              {drawing.paths.map(({ edge, d, dash }) => {
                const visible = on(edge.from) && on(edge.to)
                const highlight = visible && (lit || edge.from === active || edge.to === active)
                return (
                  <path key={`${edge.from}>${edge.to}`} d={d} fill="none" stroke="currentColor"
                    markerEnd={`url(#${marker})`} strokeWidth={highlight ? 2 : 1.5}
                    strokeDasharray={dash?.join(' ')}
                    className={cn(highlight ? 'text-primary' : 'text-muted-foreground/70', !visible && 'opacity-20')} />
                )
              })}
            </svg>
            {drawing.nodes.map((n) => {
              const props = {
                title: n.label ?? n.title,
                'aria-label': n.label,
                'aria-description': n.description,
                style: { left: n.x, top: n.y, width: MAP_DIMS.nodeW, height: MAP_DIMS.nodeH },
                className: cn('absolute flex cursor-pointer flex-col justify-center rounded-xl border bg-card px-3 text-left text-meta leading-4 hover:border-primary focus-visible:z-10 focus-visible:border-primary', !on(n.id) && 'opacity-45', selected === n.id && 'border-primary bg-secondary text-secondary-foreground'),
                onMouseEnter: () => setHovered(n.id), onMouseLeave: () => setHovered(null),
                onFocus: () => setFocused(n.id), onBlur: () => setFocused(null),
              }
              const content = <>
                <span className="line-clamp-2 font-semibold">{n.title}</span>
                {n.detail && <span className="truncate text-micro text-muted-foreground">{n.detail}</span>}
              </>
              return n.href
                ? <Link key={n.id} to={n.href} {...props}>{content}</Link>
                : <button key={n.id} type="button" {...props} aria-pressed={selected === n.id}
                    onClick={(e) => { e.stopPropagation(); onSelect?.(selected === n.id ? null : n.id) }}>{content}</button>
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
