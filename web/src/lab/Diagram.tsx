import { LAB_WORDS } from '@climb/core'
import { Minus, Plus } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react'

import type { LabRequest, LabSystem } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { clockOf, litAt, tracesOf, waitOf, type Answered } from '@/lab/answered'
import { GRID, layoutSystem, type Box, type Layout, type Places } from '@/lab/layout'
import { coveredBy, keepMovement, movementChosen, travellingAt, underWay, type Travelling } from '@/lab/movement'
import { drawModel } from '@/lab/network'
import { keyOf, placesOf, type Part } from '@/lab/part'
import {
  coloursOf,
  drawConnection,
  drawItem,
  drawRail,
  drawWorker,
  type Colours,
  type Pen,
  type Point,
} from '@/lab/parts'
import { shapeOf } from '@/lab/shape'
import type { Tier } from '@/lab/tiers'
import { fitted, kept, opening, panned, revealing, zoomed, type Size, type View } from '@/lab/view'
import { cn } from '@/lib/utils'

type Shown = { workers: Record<string, string>; inputs: LabRequest['inputs']; latest: Answered | null; faults: ReadonlyMap<string, unknown> }

// how far an arrow key moves the canvas, and a press of a button zooms it
const STEP = 48
const ZOOM = 1.25
const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: STEP, y: 0 },
  ArrowRight: { x: -STEP, y: 0 },
  ArrowUp: { x: 0, y: STEP },
  ArrowDown: { x: 0, y: -STEP },
}

// the system on a canvas, its names in HTML over it: `web-app/pages/lab/canvas.md`
export function Diagram({
  system,
  places: stands,
  tiers,
  selected,
  onSelect,
  edited,
  ...shown
}: {
  system: LabSystem
  places: Places
  // the models each worker's saved code can call
  tiers: Record<string, Tier[]>
  selected: Part | null
  onSelect: (part: Part | null) => void
  // by a part's key
  edited: ReadonlySet<string>
} & Shown) {
  const layout = useMemo(() => layoutSystem(system, LAB_WORDS.answer, tiers, stands), [system, tiers, stands])
  const surface = useRef<HTMLElement>(null)
  const { view, size, change, fit } = useView(surface, layout)
  const drag = useDrag(change)
  const canvas = useRef<HTMLCanvasElement>(null)
  const theme = useThemeChange()
  const { workers, inputs, latest, faults } = shown
  const [moves, setMoves] = useState(movementChosen)
  // the labels under a travelling value, by index. A string, so an equal one
  // renders nothing
  const [covered, setCovered] = useState('')
  useEffect(() => {
    if (!canvas.current) return
    const drawn = canvas.current
    const colours = coloursOf(drawn.parentElement!)
    let frame = 0
    const paint = () => {
      const clock = latest ? clockOf(latest) : 0
      const travelling = travellingAt(layout, latest, clock, moves)
      setCovered(coveredBy(travelling, layout.labels).join())
      const fading = draw(drawn, colours, layout, view, size, { workers, inputs, latest, faults }, clock, travelling, moves)
      if (fading || underWay(latest, clock)) frame = requestAnimationFrame(paint)
    }
    paint()
    return () => cancelAnimationFrame(frame)
  }, [layout, view, size, theme, workers, inputs, latest, faults, moves])
  const under = new Set(covered.split(',').filter(Boolean).map(Number))
  const zoom = (factor: number) =>
    change((before) => zoomed(before, { x: size.width / 2, y: size.height / 2 }, factor))
  const dots = dotStep(view.scale)
  const traces = useMemo(() => tracesOf(latest), [latest])
  const places = useMemo(
    () => placesOf(layout, new Set([...traces.values()].filter(({ error }) => error == null).map(({ worker }) => worker))),
    [layout, traces],
  )
  // the names stand in the layout's order: the inputs, the workers, the answer
  const named = [
    ...layout.inputs.map(({ id }) => keyOf({ of: 'input', id })),
    ...layout.workers.map(({ id }) => keyOf({ of: 'worker', id })),
    keyOf({ of: 'answer', id: '' }),
  ]
  const says = (part: Part) =>
    [
      LAB_WORDS.part[part.of](system.names[part.id]),
      part.of === 'worker' && tiers[part.id]?.length > 0 && LAB_WORDS.uses(tiers[part.id]),
      part.of === 'worker' && traces.get(part.id)?.error != null && LAB_WORDS.failed,
      part.of === 'worker' && faults.has(part.id) && LAB_WORDS.refused,
      edited.has(keyOf(part)) && LAB_WORDS.edited,
    ]
      .filter(Boolean)
      .join(', ')
  return (
    <div className="relative min-h-0 flex-1 overflow-clip rounded-lg bg-card">
      <section
        ref={surface}
        aria-label={LAB_WORDS.system}
        // the arrow keys pan it
        tabIndex={0}
        onClick={(event) => {
          if (!(event.target as Element).closest('button')) onSelect(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onSelect(null)
          const by = ARROWS[event.key]
          if (!by || event.altKey || event.ctrlKey || event.metaKey) return
          event.preventDefault()
          change((before) => panned(before, by))
        }}
        {...drag}
        className="absolute inset-0 cursor-grab touch-none overflow-clip bg-[radial-gradient(var(--border)_1px,transparent_1px)] outline-ring select-none focus-visible:outline-3 focus-visible:-outline-offset-3 active:cursor-grabbing"
        style={{ backgroundSize: `${dots}px ${dots}px`, backgroundPosition: `${view.x - dots / 2}px ${view.y - dots / 2}px` }}
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          {layout.labels.map(({ text, of, x, y, width, height }, index) => (
            <p
              key={index}
              title={text}
              // a part's press says its name
              aria-hidden={of === 'name' || undefined}
              className={cn(
                'absolute flex items-center',
                of === 'name'
                  ? 'justify-center text-body font-semibold'
                  : 'justify-end text-meta text-muted-foreground transition-opacity',
                under.has(index) && 'opacity-25',
              )}
              style={{ left: x, top: y, width, height }}
            >
              {/* the mark stands past the name, which keeps its place and its width */}
              <span className="relative max-w-full">
                <span className="block truncate">{text}</span>
                {of === 'name' && edited.has(named[index]) && (
                  <span
                    data-edited
                    className="absolute top-1/2 left-full ml-0.5 size-[7px] -translate-y-1/2 rounded-full border-[1.5px] border-foreground bg-card"
                  />
                )}
              </span>
            </p>
          ))}
          {/* a pointer's way to the function from its model. The function's own
              press says the tiers, and is the one a keyboard reaches */}
          {layout.workers.flatMap(({ id, models }) =>
            models.map(({ tier, at, radius }) => (
              <button
                key={`${id} ${tier}`}
                data-model={`${id} ${tier}`}
                type="button"
                tabIndex={-1}
                aria-hidden
                title={LAB_WORDS.uses([tier])}
                onClick={() => onSelect({ of: 'worker', id })}
                className="absolute cursor-pointer rounded-full hover:bg-foreground/8"
                style={{ left: at.x - radius, top: at.y - radius, width: radius * 2, height: radius * 2 }}
              />
            )),
          )}
          {places.map(({ part, box }) => (
            <button
              key={keyOf(part)}
              id={`part-${keyOf(part)}`}
              type="button"
              aria-label={says(part)}
              // says what the dot means to a pointer too
              title={says(part)}
              aria-pressed={selected !== null && keyOf(selected) === keyOf(part)}
              onClick={() => onSelect(part)}
              onFocus={(event) => {
                // a press is under the pointer already, and would move with it
                if (event.currentTarget.matches(':focus-visible'))
                  change((before) => revealing(before, box, size))
              }}
              className="absolute cursor-pointer rounded-md hover:bg-foreground/8 aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-primary"
              style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
            />
          ))}
        </div>
      </section>
      <div className="absolute bottom-3 left-3 flex gap-1 bg-card">
        <Button variant="outline" size="icon" aria-label={LAB_WORDS.zoomOut} title={LAB_WORDS.zoomOut} onClick={() => zoom(1 / ZOOM)}>
          <Minus />
        </Button>
        <Button variant="outline" size="icon" aria-label={LAB_WORDS.zoomIn} title={LAB_WORDS.zoomIn} onClick={() => zoom(ZOOM)}>
          <Plus />
        </Button>
        <Button variant="outline" onClick={fit}>
          {LAB_WORDS.fit}
        </Button>
        <label className="flex cursor-pointer items-center gap-2 px-2 text-meta">
          {LAB_WORDS.movement}
          <Switch
            size="sm"
            checked={moves}
            onCheckedChange={(on) => {
              setMoves(on)
              keepMovement(on)
            }}
          />
        </label>
      </div>
    </div>
  )
}

// the dots move and grow with the system, and double their step rather than
// crowd or thin out. A part stands on one, which its tile centres
const dotStep = (scale: number) => GRID * scale * 2 ** -Math.round(Math.log2(scale))

// answers whether a function is still fading, so the next frame differs
function draw(
  canvas: HTMLCanvasElement,
  colours: Colours,
  layout: Layout,
  view: View,
  size: Size,
  shown: Shown,
  clock: number,
  travelling: Travelling[],
  moves: boolean,
): boolean {
  const g = canvas.getContext('2d')
  if (!g) return false
  const { workers, inputs, latest, faults } = shown
  const density = view.scale * devicePixelRatio
  canvas.width = size.width * devicePixelRatio
  canvas.height = size.height * devicePixelRatio
  g.setTransform(density, 0, 0, density, view.x * devicePixelRatio, view.y * devicePixelRatio)
  const pen: Pen = { g, colours, scale: density }
  const traces = tracesOf(latest)
  let fading = false
  for (const { ports } of layout.workers) drawRail(pen, ports)
  for (const { route } of layout.connections) drawConnection(pen, route)
  // an input typed as unreadable JSON has no value, and draws as anything else
  layout.inputs.forEach(({ id, at }, seed) => drawItem(pen, at, shapeOf(inputs[id]), false, seed))
  layout.workers.forEach(({ id, at, output, models }, index) => {
    const trace = traces.get(id)
    const failed = trace?.error != null
    const own = latest?.traces.find(({ worker }) => worker === id)
    const wait = latest && waitOf(clock, latest, own)
    // a function waits while its model works. The code can have lost the model
    // since the send, and the function then stays lit
    const waits = wait !== null && models.some(({ tier }) => tier === wait.tier)
    const lit = latest && !waits ? litAt(clock, latest, own) : 0
    fading ||= lit > 0 && trace !== undefined
    for (const model of models) drawModel(pen, at, model, wait?.tier === model.tier ? wait.share : null, moves)
    drawWorker(pen, at, { failed: failed || faults.has(id), lit }, workers[id], view.scale)
    // a failed worker's trace holds a null output, which is no value. The
    // answer is drawn once it has arrived
    if (trace && !failed && (output || latest?.state === 'finished'))
      drawItem(pen, output ?? layout.answer, shapeOf(trace.output), false, layout.inputs.length + index)
  })
  const sources = [...layout.inputs, ...layout.workers].map(({ id }) => id)
  for (const { source, value, at, moving } of travelling)
    drawItem(pen, at, shapeOf(value), moving, sources.indexOf(source))
  return fading
}

type Change = (to: (before: View) => View) => void

// the opening view and the fitted one follow the canvas's size until the user
// moves the system
function useView(surface: RefObject<HTMLElement | null>, layout: Layout) {
  const [size, setSize] = useState<Size>({ width: layout.width, height: layout.height })
  const [chosen, setChosen] = useState<View | 'opening' | 'fitted'>('opening')
  const change = useCallback<Change>(
    (to) => setChosen((before) => kept(to(viewOf(before, layout, size)), layout, size)),
    [layout, size],
  )
  useLayoutEffect(() => {
    const host = surface.current
    if (!host) return
    const measure = () => {
      // hidden behind another tab, it keeps the size it had
      if (host.clientWidth > 0) setSize({ width: host.clientWidth, height: host.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [surface])
  useEffect(() => {
    const host = surface.current
    if (!host) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
      const [x, y] = [event.deltaX * unit, event.deltaY * unit]
      // a trackpad's pinch arrives as a wheel with Ctrl held, in small steps,
      // and a mouse's notch in one large step
      if (event.ctrlKey || event.metaKey) {
        const by = Math.exp(-Math.max(-25, Math.min(25, y)) / 100)
        change((before) => zoomed(before, pointIn(host, event), by))
      } else change((before) => panned(before, { x: -x, y: -y }))
    }
    // React listens passively, which could not stop the page's own zoom
    host.addEventListener('wheel', wheel, { passive: false })
    return () => host.removeEventListener('wheel', wheel)
  }, [surface, change])
  const view = useMemo(() => viewOf(chosen, layout, size), [chosen, layout, size])
  return { view, size, change, fit: () => setChosen('fitted') }
}

function viewOf(chosen: View | 'opening' | 'fitted', system: Box, canvas: Size): View {
  if (chosen === 'opening') return opening(system, canvas)
  return chosen === 'fitted' ? fitted(system, canvas) : kept(chosen, system, canvas)
}

// how far a pointer moves before a press becomes a drag
const SLACK = { mouse: 4, touch: 10 }

// one pointer pans, and two pan and zoom round the point between them. A
// pointer is captured once it drags: the capture would take a part's click
function useDrag(change: Change) {
  const held = useRef(new Map<number, Point>())
  const dragging = useRef(false)
  const grip = () => {
    const points = [...held.current.values()].slice(0, 2)
    const [one, other = one] = points
    return {
      at: { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 },
      spread: Math.hypot(one.x - other.x, one.y - other.y),
    }
  }
  const release = (event: PointerEvent) => void held.current.delete(event.pointerId)
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      held.current.set(event.pointerId, pointIn(event.currentTarget, event))
      dragging.current = held.current.size > 1
      if (dragging.current)
        for (const id of held.current.keys()) event.currentTarget.setPointerCapture(id)
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const from = held.current.get(event.pointerId)
      if (!from) return
      const to = pointIn(event.currentTarget, event)
      if (!dragging.current) {
        const slack = event.pointerType === 'mouse' ? SLACK.mouse : SLACK.touch
        if (Math.hypot(to.x - from.x, to.y - from.y) < slack) return
        dragging.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      const before = grip()
      held.current.set(event.pointerId, to)
      const after = grip()
      const by = { x: after.at.x - before.at.x, y: after.at.y - before.at.y }
      const factor = before.spread > 0 && after.spread > 0 ? after.spread / before.spread : 1
      change((view) => zoomed(panned(view, by), after.at, factor))
    },
    // a pointer not captured can leave and be let go elsewhere
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) release(event)
    },
    onPointerUp: release,
    onPointerCancel: release,
    // a finger starts captured by the part under it, whose loss is this one's gain
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
      if (event.target === event.currentTarget) release(event)
    },
    // a drag that ends on a part opens nothing; the keyboard's click has no detail
    onClickCapture: (event: MouseEvent) => {
      if (dragging.current && event.detail > 0) event.stopPropagation()
    },
  }
}

function pointIn(host: HTMLElement, { clientX, clientY }: { clientX: number; clientY: number }): Point {
  const { left, top } = host.getBoundingClientRect()
  return { x: clientX - left, y: clientY - top }
}

// a canvas keeps the colours it was drawn in, so a new scheme draws it again
function useThemeChange() {
  const [changes, setChanges] = useState(0)
  useEffect(() => {
    const observer = new MutationObserver(() => setChanges((before) => before + 1))
    observer.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  return changes
}
