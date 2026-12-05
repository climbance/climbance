import { BookOpen, Crosshair, Play } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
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
import { GraphView } from '@/components/GraphView'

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
  const [picked, setPicked] = useState<string | null>(null)
  const layout = useMemo(() => layoutClusters(c, c.graph!, MAP_DIMS, withLessons), [c, withLessons])
  const at = useMemo(() => new Map(layout.nodes.map((n) => [n.sub, n])), [layout])
  const lit = useMemo(() => mapLit(c, layout, picked, focus), [c, layout, picked, focus])
  const titles = useMemo(() => mapTitles(c), [c])
  const paths = useMemo(() => edgePaths(layout), [layout])
  const sel = picked ? at.get(picked) : undefined

  return (
    <div className="space-y-stack">
      <GraphView
        label={mapOf(c.title)}
        width={layout.width}
        height={layout.height}
        paths={paths}
        clusters={layout.clusters.map((k) => ({ ...k, title: titles.get(k.topic) ?? k.topic }))}
        nodes={layout.nodes.map((n) => {
          const slug = lessonSlug(n.sub)
          const lesson = slug ? c.graph?.lesson(slug) : undefined
          const title = lesson?.title ?? subTitle(c, n.sub)
          return {
            id: n.sub, x: n.x, y: n.y, topic: n.topic, title,
            label: slug ? mapLessonLabel(title) : title,
            detail: slug
              ? (lesson ? lessonNode(b.lessonState(c, lesson)) : LESSON_FALLBACK)
              : foundationsProgress(b, c, n.topic, n.sub).line,
          }
        })}
        selected={picked}
        lit={lit}
        onSelect={setPicked}
        opening={(viewport) => mapOpening(b, c, layout.nodes, viewport, 1, focus)}
        controls={(c.graph?.lessons.length ?? 0) > 0 && (
          <Toggle size="sm" variant="outline" pressed={withLessons}
            onPressedChange={(show) => {
              setWithLessons(show)
              if (!show && picked && lessonSlug(picked)) setPicked(null)
            }}>
            {MAP_LESSONS}
          </Toggle>
        )}
      />

      {sel && (
        <div className="lg:sticky lg:bottom-2">
          <Picked n={sel} c={c} b={b} focus={focus} onStart={onStart} onAim={onAim} />
        </div>
      )}
    </div>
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
