import { BookOpen, Crosshair, Maximize, Minus, Play, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  cut,
  aimedAt,
  foundationsProgress,
  MODULE_FOCUS,
  MODULE_FOCUSED,
  topicTitle,
  edgePaths,
  layoutClusters,
  lessonNode,
  lessonPanelSub,
  lessonSlug,
  lessonView,
  MAP_DIMS,
  MAP_FIT,
  MAP_LESSONS,
  MAP_READ,
  MODULE_START,
  mapLit,
  mapTitles,
  subTitle,
  type Board,
  type Course,
  type Focus,
  type PlacedNode,
  ZOOM_OUT,
  ZOOM_IN,
  mapOf,
  mapOpening,
  mapLessonLabel,
  LESSON_FALLBACK,
} from '@climb/core'

import { Link } from 'react-router'

import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { lessonPath } from '@/knowledge/paths'
import type { Scope } from '@/knowledge/StartSheet'
import { cn } from '@/lib/utils'

const W = MAP_DIMS.nodeW
const H = MAP_DIMS.nodeH
const ZOOMS = [0.5, 0.75, 1, 1.25]

type Props = {
  c: Course
  b: Board
  focus: Focus | null
  onStart: (s: Scope) => void
  onAim: (topic: string, sub: string) => void
}

// a module's prerequisite graph, laid out by the core as the phone lays it out:
// `web-app/README.md`, The structure
export function ModuleMap({ c, b, focus, onStart, onAim }: Props) {
  const [withLessons, setWithLessons] = useState(false)
  const [zoom, setZoom] = useState(2)
  const [picked, setPicked] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const layout = useMemo(() => layoutClusters(c, c.graph!, MAP_DIMS, withLessons), [c, withLessons])
  const at = useMemo(() => new Map(layout.nodes.map((n) => [n.sub, n])), [layout])
  const lit = useMemo(() => mapLit(c, layout, picked, focus), [c, layout, picked, focus])
  const titles = useMemo(() => mapTitles(c), [c])
  const paths = useMemo(() => edgePaths(layout), [layout])
  const scale = ZOOMS[zoom]

  // opens on the focus, else the first group with new work, as the phone's map does
  useEffect(() => {
    const el = box.current
    const opening =
      el && mapOpening(b, c, layout.nodes, { w: el.clientWidth, h: el.clientHeight }, scale, focus)
    if (!el || !opening) return
    el.scrollLeft = opening.left
    el.scrollTop = opening.top
    // the first frame alone: a later zoom keeps the reader's place
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const on = (k: string) => !lit || lit.has(k)
  const sel = picked ? at.get(picked) : undefined

  return (
    <div className="space-y-stack">
      <div className="flex flex-wrap items-center gap-stack text-meta">
        <span className="flex-1" />
        {(c.graph?.lessons.length ?? 0) > 0 && (
          <Toggle
            size="sm"
            variant="outline"
            pressed={withLessons}
            onPressedChange={setWithLessons}
          >
            {MAP_LESSONS}
          </Toggle>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={ZOOM_OUT}
          disabled={zoom === 0}
          onClick={() => setZoom(zoom - 1)}
        >
          <Minus />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={ZOOM_IN}
          disabled={zoom === ZOOMS.length - 1}
          onClick={() => setZoom(zoom + 1)}
        >
          <Plus />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={MAP_FIT} onClick={() => setZoom(0)}>
          <Maximize />
        </Button>
      </div>

      <div ref={box} className="h-[60vh] overflow-auto rounded-xl border bg-card">
        <svg
          width={layout.width * scale}
          height={layout.height * scale}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          onClick={() => setPicked(null)}
          role="img"
          aria-label={mapOf(c.title)}
        >
          {layout.clusters.map((k) => (
            <g key={k.topic} opacity={on(`cluster:${k.topic}`) ? 1 : 0.35}>
              <rect
                x={k.x}
                y={k.y}
                width={k.w}
                height={k.h}
                rx={18}
                className="fill-card stroke-border"
              />
              <text
                x={k.x + 16}
                y={k.y + 22}
                className="fill-muted-foreground text-meta font-medium"
              >
                {titles.get(k.topic) ?? k.topic}
              </text>
            </g>
          ))}
          {paths.map(({ edge: e, d, dash }) => {
            const shown = on(e.from) && on(e.to)
            return (
              <path
                key={`${e.from}>${e.to}`}
                d={d}
                fill="none"
                strokeDasharray={dash?.join(' ')}
                strokeWidth={shown && lit ? 2 : 1.2}
                opacity={shown ? 0.9 : 0.12}
                className={
                  shown && lit
                    ? 'stroke-brand-deep'
                    : e.kind === 'teaches'
                      ? 'stroke-brand'
                      : 'stroke-muted-foreground'
                }
              />
            )
          })}
          {layout.nodes.map((n) => (
            <Node
              key={n.sub}
              n={n}
              c={c}
              b={b}
              title={subTitle(c, n.sub)}
              progress={n.kind === 'quiz' ? foundationsProgress(b, c, n.topic, n.sub).line : null}
              picked={n.sub === picked}
              dim={!on(n.sub)}
              onPick={() => setPicked(n.sub === picked ? null : n.sub)}
            />
          ))}
        </svg>
      </div>

      {sel && <Picked n={sel} c={c} b={b} focus={focus} onStart={onStart} onAim={onAim} />}
    </div>
  )
}

function Node(props: {
  n: PlacedNode
  c: Course
  b: Board
  title: string
  progress: string | null
  picked: boolean
  dim: boolean
  onPick: () => void
}) {
  const { n, picked } = props
  const ring = picked ? 'stroke-brand-deep' : 'stroke-border'
  const select = (event: React.MouseEvent) => {
    event.stopPropagation()
    props.onPick()
  }
  const slug = lessonSlug(n.sub)
  const lesson = slug ? props.c.graph?.lesson(slug) : undefined
  return (
    <g
      opacity={props.dim ? 0.2 : 1}
      onClick={select}
      className="cursor-pointer"
      role="button"
      aria-label={n.kind === 'lesson' ? mapLessonLabel(lesson?.title ?? n.sub) : props.title}
    >
      {n.kind === 'lesson' ? (
        <>
          <rect
            x={n.x}
            y={n.y}
            width={W}
            height={H}
            rx={4}
            className={cn('fill-card', ring)}
            strokeWidth={picked ? 2.5 : 2}
          />
          <text x={n.x + 20} y={n.y + 22} className="fill-muted-foreground text-meta">
            {lesson ? lessonNode(props.b.lessonState(props.c, lesson)) : LESSON_FALLBACK}
          </text>
          <text x={n.x + 20} y={n.y + 40} className="fill-foreground text-meta">
            {cut(lesson?.title ?? n.sub, 19)}
          </text>
        </>
      ) : (
        <>
          <rect
            x={n.x}
            y={n.y}
            width={W}
            height={H}
            rx={12}
            className={cn(picked ? 'fill-brand-wash' : 'fill-muted', ring)}
            strokeWidth={picked ? 2 : 1}
          />
          <text x={n.x + 12} y={n.y + 22} className="fill-foreground text-meta">
            {cut(props.title, 21)}
          </text>
          <text x={n.x + 12} y={n.y + 41} className="fill-muted-foreground text-micro">
            {props.progress}
          </text>
        </>
      )}
    </g>
  )
}

// what the picked node offers, as the phone's node card does
function Picked(props: {
  n: PlacedNode
  c: Course
  b: Board
  focus: Focus | null
  onStart: (s: Scope) => void
  onAim: (topic: string, sub: string) => void
}) {
  const { n, c, b } = props
  const slug = lessonSlug(n.sub)
  if (slug) {
    const v = lessonView(b, c, slug)
    if (!v) return null
    return (
      <Panel>
        <p className="font-medium">{v.title}</p>
        <p className="text-meta text-muted-foreground">{lessonPanelSub(v.state)}</p>
        <p className="text-meta">{v.teaches}</p>
        {v.pretest && <p className="text-meta text-muted-foreground">{v.pretest}</p>}
        <div>
          <Button asChild variant="outline" size="sm">
            <Link to={lessonPath(c.slug, slug)}>
              <BookOpen />
              {MAP_READ}
            </Link>
          </Button>
        </div>
      </Panel>
    )
  }
  const aimed = aimedAt(props.focus, c.slug, n.topic, n.sub)
  return (
    <Panel>
      <div>
        <p className="font-medium">{subTitle(c, n.sub)}</p>
        <p className="text-meta text-muted-foreground">{topicTitle(c, n.topic)}</p>
      </div>
      <p className="text-meta">{foundationsProgress(b, c, n.topic, n.sub).line}</p>
      <div className="flex gap-stack">
        <Button
          variant="outline"
          size="sm"
          onClick={() => props.onStart({ course: c.slug, topic: n.topic, sub: n.sub })}
        >
          <Play />
          {MODULE_START}
        </Button>
        <Button variant="outline" size="sm" disabled={aimed} onClick={() => props.onAim(n.topic, n.sub)}>
          <Crosshair />
          {aimed ? MODULE_FOCUSED : MODULE_FOCUS}
        </Button>
      </div>
    </Panel>
  )
}
