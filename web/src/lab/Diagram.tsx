import { LAB_WORDS } from '@climb/core'
import { Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import type { LabRequest } from '@/api/client'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { answeringOf, clockOf, litAt, restingOf, tracesOf, waitOf, type Answered } from '@/lab/answered'
import { arranged } from '@/lab/arrange'
import { among, copiesAt, insertsCopy, middleOf, type Copy } from '@/lab/copying'
import { movableAt, useDrag, useView } from '@/lab/gestures'
import type { History } from '@/lab/history'
import { GRID, layoutSystem, NAME, portsOf, startOf, type Drawn, type Layout, type Places, type Port, type Route } from '@/lab/layout'
import { coveredBy, keepMovement, movementChosen, travellingAt, underWay, type Travelling } from '@/lab/movement'
import { insertsHeld, insertsNew, isFree, lineAt, type Inserting, type Line } from '@/lab/inserting'
import { drawModel } from '@/lab/network'
import { keyOf, movableOf, movedBy, placesOf, type Part } from '@/lab/part'
import {
  coloursOf,
  drawConnection,
  drawItem,
  drawPulled,
  drawRail,
  drawRing,
  drawStart,
  drawTaking,
  drawWaiting,
  drawWorker,
  type Colours,
  type Pen,
  type Point,
} from '@/lab/parts'
import { over, type Moves } from '@/lab/places'
import { stepAt } from '@/lab/placing'
import { freeSpot } from '@/lab/spots'
import { endsOf, openTo, outcomeOf, plusesOf, targetAt, type Adding, type Adds, type Outcome, type Pull } from '@/lab/pulling'
import { shapeOf } from '@/lab/shape'
import type { Tier } from '@/lab/tiers'
import { panned, revealing, zoomed, type Size, type View } from '@/lab/view'
import { sameEnd, type End, type SourceChange } from '@/lab/wires'
import { cn } from '@/lib/utils'

type Shown = { workers: Record<string, string>; inputs: LabRequest['inputs']; latest: Answered | null }

export const CANVAS = 'lab-canvas-surface'
// how far an arrow key moves the canvas, and a press of a button zooms it
const STEP = 48
const ZOOM = 1.25
const STILL: Point = { x: 0, y: 0 }
// how near its start a new connection let go was only a slip
const SLIP = 32
// a keyboard of another alphabet names the key by its place
const isKey = ({ key, code }: KeyboardEvent, letter: string) =>
  key.toLowerCase() === letter || (key > '~' && code === `Key${letter.toUpperCase()}`)
const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: STEP, y: 0 },
  ArrowRight: { x: -STEP, y: 0 },
  ArrowUp: { x: 0, y: STEP },
  ArrowDown: { x: 0, y: -STEP },
}

// where an undo is of something else, or would move a part unseen
const ELSEWHERE = `[aria-label="${LAB_WORDS.panel}"], input, textarea, [contenteditable], [role=dialog], [role=menu]`

// where a press of Delete is of the parts, apart from the canvas: the heading of
// the part the panel shows, or nothing
const ON_PART = `[aria-label="${LAB_WORDS.panel}"] h2, body`

// `at` is where the pointer is
type Carried = { keys: ReadonlySet<string>; by: Point; at: Point }
type Pulled = Pull & { at: Point }

// the system on a canvas, its names in HTML over it: `web-app/pages/lab/canvas.md`
export function Diagram({
  system,
  places: stands,
  onMove,
  onConnect,
  adding,
  history,
  tiers,
  selected,
  onSelect,
  onName,
  onPlace,
  onInsert,
  onCopy,
  onRemove,
  edited,
  ...shown
}: {
  system: Drawn
  places: Places
  // `run` names the moves undone as one when each soon follows the last
  onMove: (name: string, moves: Moves, run?: string) => void
  onConnect: (name: string, changes: SourceChange[], adds?: Adds) => void
  adding: Adding
  history: History
  // the models each worker's applied code can call
  tiers: Record<string, Tier[]>
  selected: Part | null
  onSelect: (part: Part | null) => void
  // edits a function's name
  onName: (id: string) => void
  // places a function on a step of the grid, connected to `source` or inserted
  // into `line`
  onPlace: (at: Point, source: string | null, line?: Line) => void
  // moves a function onto a connection, which `changes` lead through it
  onInsert: (moves: Moves, changes: SourceChange[]) => void
  // places the copies, and `changes` insert one alone into a connection. None
  // where only parts that cannot be copied were asked for
  onCopy: (copies: Copy[], changes: SourceChange[]) => void
  // removes these functions. None where only parts that stay were asked for
  onRemove: (ids: string[]) => void
  // by a part's key
  edited: ReadonlySet<string>
} & Shown) {
  // the parts to move together, by key. Apart from the part the panel shows
  const [picked, setChosen] = useState<ReadonlySet<string>>(new Set())
  const chosen = useMemo(() => {
    const stands = new Set([...system.inputs.map((id) => `input-${id}`), ...Object.keys(system.workers).map((id) => `worker-${id}`), 'answer-'])
    return new Set([...picked].filter((key) => stands.has(key)))
  }, [picked, system])
  // what a drag carries, and how many steps of the grid it has gone
  const [carried, setCarried] = useState<Carried | null>(null)
  // read as the pointer lets go, which can come before the last step renders
  const carry = useRef<Carried | null>(null)
  const show = (next: Carried | null) => {
    carry.current = next
    setCarried(next)
  }
  const layout = useMemo(() => {
    const now = carried ? over(stands, movedBy(stands, carried.keys, carried.by)) : stands
    return layoutSystem(system, LAB_WORDS.answer, tiers, now)
  }, [system, tiers, stands, carried])
  // the connection being pulled, read as the pointer lets go as `carry` is
  const [held, setPulled] = useState<Pulled | null>(null)
  const pulling = useRef<Pulled | null>(null)
  const pull = (next: Pulled | null) => {
    pulling.current = next
    setPulled(next)
  }
  // another device can remove the part it is pulled from
  const pulled = held && (system.inputs.includes(held.source) || held.source in system.workers) ? held : null
  // the connection let go over empty canvas, while its menu is open
  const [asking, setAsking] = useState<{ source: string; at: Point } | null>(null)
  // what the next click places, a new function or copies of these, and where the
  // pointer is
  const [aiming, setAiming] = useState<{ copies: string[] | null } | null>(null)
  const [aim, setAim] = useState<Point | null>(null)
  // where a mouse last was over the canvas, in the window's units
  const hovering = useRef<{ clientX: number; clientY: number } | null>(null)
  const stopAiming = () => {
    setAiming(null)
    setAim(null)
  }
  useEffect(() => {
    if (!aiming) return
    // before the panel or the canvas hears the key
    const escaped = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      stopAiming()
    }
    window.addEventListener('keydown', escaped, true)
    return () => window.removeEventListener('keydown', escaped, true)
  }, [aiming])
  const surface = useRef<HTMLElement>(null)
  const { view, size, change, hold, fit } = useView(surface, layout)
  const resting = useMemo(() => restingOf(shown.latest, system.output), [shown.latest, system.output])
  const places = useMemo(() => placesOf(layout, resting), [layout, resting])
  const ends = useMemo(() => endsOf(layout), [layout])
  const ending = ({ at, ...pull }: Pulled): Outcome => {
    const [x, y] = [at.x * view.scale + view.x, at.y * view.scale + view.y]
    // let go outside the canvas, which is not its empty part
    const outside = x < 0 || y < 0 || x > size.width || y > size.height
    const start = startOf(layout, pull.source)
    const slipped = !pull.from && Math.hypot(at.x - start.x, at.y - start.y) < SLIP
    return outcomeOf(system, pull, outside || slipped ? { of: 'part' } : targetAt(at, ends, places, plusesOf(system, pull, layout)), adding)
  }
  // the lab without a function dragged alone and connected to nothing. A
  // connection would else make way for the function
  const freeOf = (held: Carried | null) => {
    const id = held?.keys.size === 1 && Object.keys(system.workers).find((each) => held.keys.has(keyOf({ of: 'worker', id: each })))
    return id && isFree(system, id) ? id : null
  }
  const lone = freeOf(carried)
  const behind = (id: string) => {
    const workers = Object.fromEntries(Object.entries(system.workers).filter(([each]) => each !== id))
    return layoutSystem({ ...system, workers }, LAB_WORDS.answer, tiers, stands)
  }
  // what letting go of the dragged function would insert, if anything
  const insertionOf = (held: Carried, id = freeOf(held), rest = id === null ? null : behind(id)): Inserting | null => {
    if (id === null || !rest || (held.by.x === 0 && held.by.y === 0)) return null
    const { x, y } = stands.parts[id]
    const line = lineAt({ x: (x + held.by.x) * GRID, y: (y + held.by.y) * GRID }, rest)
    return line && insertsHeld(system, line, id)
  }
  const drag = useDrag(change, view, {
    start(grip) {
      hold(true)
      if ('pull' in grip) {
        const held: Pull = JSON.parse(grip.pull)
        return pull({ ...held, at: startOf(layout, held.source) })
      }
      const key = grip.part
      show({ keys: chosen.has(key) ? chosen : new Set([key]), by: STILL, at: STILL })
    },
    to(by, at) {
      if (pulling.current) return pull({ ...pulling.current, at })
      const steps = { x: Math.round(by.x / GRID), y: Math.round(by.y / GRID) }
      const held = carry.current
      if (held && (held.by.x !== steps.x || held.by.y !== steps.y)) show({ ...held, by: steps, at })
    },
    end(kept) {
      if (pulling.current) {
        const { source, at } = pulling.current
        const { name, changes, adds, places } = ending(pulling.current)
        pull(null)
        hold(false)
        if (kept && name) onConnect(name, changes, adds)
        if (kept && places) setAsking({ source, at })
        return
      }
      const held = carry.current
      if (kept && held && (held.by.x !== 0 || held.by.y !== 0)) {
        const moved = movedBy(stands, held.keys, held.by)
        const changes = insertionOf(held)?.changes ?? []
        if (changes.length > 0) onInsert(moved, changes)
        else onMove('move', moved)
      }
      show(null)
      hold(false)
    },
  })
  const changes = useSyncExternalStore(history.subscribe, history.snapshot)
  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.defaultPrevented) return
      const is = (letter: string) => isKey(event, letter)
      const act = is('z') ? (event.shiftKey ? history.redo : history.undo) : is('y') && event.ctrlKey ? history.redo : null
      if (!act || carry.current || pulling.current || (event.target instanceof Element && event.target.closest(ELSEWHERE))) return
      event.preventDefault()
      act()
    }
    window.addEventListener('keydown', pressed)
    return () => window.removeEventListener('keydown', pressed)
  }, [history])
  // where the pointer is, in the system's units
  const unitAt = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
    const { left, top } = surface.current!.getBoundingClientRect()
    return { x: (clientX - left - view.x) / view.scale, y: (clientY - top - view.y) / view.scale }
  }
  // the parts a key is pressed for, or null where a key is not for the canvas
  const askedBy = ({ target }: KeyboardEvent): string[] | null => {
    if (!(target instanceof Element && (surface.current?.contains(target) || target.matches(ON_PART)))) return null
    // a value is no part of its own
    const focused = target.id.startsWith('part-output-') ? null : movableAt(target)
    const one = focused === undefined && selected && selected.of !== 'output' ? keyOf(selected) : focused
    return chosen.size > 0 ? [...chosen] : one ? [one] : []
  }
  const putCopies = (ids: string[], step: Point, line?: Line) => {
    const places = copiesAt(stands, ids, step)
    const copies = ids.map((of) => ({ id: crypto.randomUUID(), of, place: places[of] }))
    // shown as selected once the account has stored them
    setChosen(new Set(copies.length > 1 ? copies.map(({ id }) => keyOf({ of: 'worker', id })) : []))
    onCopy(copies, line && ids.length === 1 ? insertsCopy(system, line, ids[0], copies[0].id).changes : [])
  }
  // in the middle of the view, or near it
  const placeFree = () => {
    stopAiming()
    const middle = { x: (size.width / 2 - view.x) / view.scale, y: (size.height / 2 - view.y) / view.scale }
    const step = freeSpot(system, stands, tiers, stepAt(middle, false))
    hold(false)
    change((before) => revealing(before, { x: step.x * GRID - 64, y: step.y * GRID - 64, width: 128, height: 128 }, size))
    onPlace(step, null)
  }
  const functionsIn = (keys: string[]) => Object.keys(system.workers).filter((id) => keys.includes(keyOf({ of: 'worker', id })))
  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return
      const held = event.metaKey || event.ctrlKey
      const busy = carry.current || pulling.current || asking || aiming || event.repeat
      const keys = askedBy(event)
      if (!keys) return
      // a Mac's delete key is a Backspace
      if (!held && ['Delete', 'Backspace'].includes(event.key)) {
        if (busy || keys.length === 0) return
        event.preventDefault()
        // what has the focus can go, and the undo key is heard here
        surface.current?.focus()
        onRemove(functionsIn(keys))
      }
      if (held && !event.shiftKey && isKey(event, 'd')) {
        // also with nothing to copy: the browser would add a bookmark
        event.preventDefault()
        if (busy || keys.length === 0) return
        const copies = functionsIn(keys)
        if (copies.length === 0) return onCopy([], [])
        if (!hovering.current) return putCopies(copies, freeSpot(system, stands, tiers, middleOf(stands, copies), { ids: copies, at: (step) => copiesAt(stands, copies, step) }))
        setAiming({ copies })
        setAim(unitAt(hovering.current))
      }
    }
    window.addEventListener('keydown', pressed)
    return () => window.removeEventListener('keydown', pressed)
  })
  const toggle = (key: string) =>
    setChosen((held) => new Set(held.has(key) ? [...held].filter((each) => each !== key) : [...held, key]))
  const canvas = useRef<HTMLCanvasElement>(null)
  const outcome = pulled && ending(pulled)
  // the line lands on the input it would connect to
  const pluses = pulled ? plusesOf(system, pulled, layout) : []
  const landing = outcome?.adds
    ? pluses.find(({ id }) => id === outcome.adds!.worker)?.at
    : outcome?.end && ends.find(({ end }) => sameEnd(end, outcome.end!))?.at
  const [landsX, landsY] = [landing?.x, landing?.y]
  const line = useMemo(
    () => {
      const drawn = pulled ?? asking
      return drawn && { from: startOf(layout, drawn.source), to: { x: landsX ?? drawn.at.x, y: landsY ?? drawn.at.y } }
    },
    [layout, pulled, asking, landsX, landsY],
  )
  // the connection whose end is pulled is drawn as the pulled line alone
  const lifted = pulled?.from
  const rest = useMemo(
    () => (lone === null ? null : behind(lone)),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [lone, system, tiers, stands],
  )
  const drawnLayout = useMemo(
    () => (lifted ? without(layout, lifted) : rest ? { ...layout, connections: rest.connections } : layout),
    [layout, lifted, rest],
  )
  // where a new function would be inserted, by a click at this place
  const lineUnder = (at: Point) => {
    const { x, y } = stepAt(at, false)
    return lineAt({ x: x * GRID, y: y * GRID }, layout)
  }
  // another device can remove an original
  const copying = useMemo(() => aiming?.copies?.filter((id) => id in system.workers) ?? null, [aiming, system])
  const aimed = aim && lineUnder(aim)
  // several copies are only placed
  const insertedAt = (line: Line) =>
    !copying ? insertsNew(system, line) : copying.length === 1 ? insertsCopy(system, line, copying[0], '') : null
  const inserting = carried ? insertionOf(carried, lone, rest) : aimed ? insertedAt(aimed) : null
  const [atX, atY] = aim && copying ? [stepAt(aim, false).x, stepAt(aim, false).y] : [null, null]
  const ghosts = useMemo(() => {
    if (atX === null || !copying?.length) return null
    const parts = copiesAt(stands, copying, { x: atX, y: atY })
    return layoutSystem(among(system, copying), LAB_WORDS.answer, tiers, { ...stands, parts })
  }, [atX, atY, copying, system, tiers, stands])
  const pointer = carried?.at ?? aim
  // by its value: a line found anew draws nothing again
  const takingKey = JSON.stringify(inserting?.line?.route ?? null)
  const taking = useMemo<Route | null>(() => JSON.parse(takingKey), [takingKey])
  const theme = useThemeChange()
  const { workers, inputs, latest } = shown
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
      const travelling = travellingAt(drawnLayout, latest, clock, moves)
      setCovered(coveredBy(travelling, layout.labels).join())
      const fading = draw(drawn, colours, drawnLayout, line, taking, view, size, { workers, inputs, latest }, resting, clock, travelling, moves)
      if (fading || underWay(latest, clock)) frame = requestAnimationFrame(paint)
    }
    paint()
    return () => cancelAnimationFrame(frame)
  }, [layout, drawnLayout, line, taking, view, size, theme, workers, inputs, latest, resting, moves])
  const ghost = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!ghost.current || !ghosts) return
    const colours = coloursOf(ghost.current.parentElement!)
    draw(ghost.current, colours, ghosts, null, null, view, size, { workers, inputs: {}, latest: null }, new Set(), 0, [], false)
  }, [ghosts, view, size, theme, workers])
  const under = new Set(covered.split(',').filter(Boolean).map(Number))
  const zoom = (factor: number) =>
    change((before) => zoomed(before, { x: size.width / 2, y: size.height / 2 }, factor))
  const dots = dotStep(view.scale)
  const traces = useMemo(() => tracesOf(latest), [latest])
  // the names stand in the layout's order: the inputs, the workers, the answer
  const named = [
    ...layout.inputs.map(({ id }) => keyOf({ of: 'input', id })),
    ...layout.workers.map(({ id }) => keyOf({ of: 'worker', id })),
    keyOf({ of: 'answer', id: '' }),
  ]
  // a plain press opens a part, and ends the selection
  const open = (part: Part) => {
    setChosen(new Set())
    onSelect(part)
  }
  const says = (part: Part) =>
    [
      LAB_WORDS.part[part.of](system.names[part.id]),
      part.of === 'worker' && tiers[part.id]?.length > 0 && LAB_WORDS.uses(tiers[part.id]),
      part.of === 'worker' && traces.get(part.id)?.error != null && LAB_WORDS.failed,
      ...(part.of === 'worker' ? wanting(portsOf(system, part.id)) : []),
      edited.has(keyOf(part)) && LAB_WORDS.edited[part.of === 'input' ? 'input' : 'worker'],
      chosen.has(keyOf(part)) && LAB_WORDS.selected,
    ]
      .filter(Boolean)
      .join(', ')
  // where a pointer pulls from. A keyboard has no way to pull yet
  const handle = (key: string, pull: Pull, { x, y }: Point, half: number, part: Part, title: string = LAB_WORDS.pull.start) => (
    <button
      key={key}
      data-pulls={JSON.stringify(pull)}
      type="button"
      tabIndex={-1}
      aria-hidden
      title={title}
      onClick={({ shiftKey }) => (shiftKey ? toggle(movableOf(part)) : open(part))}
      className="absolute cursor-crosshair rounded-full hover:bg-foreground/8"
      style={{ left: x - half, top: y - 12, width: half * 2, height: 24 }}
    />
  )
  return (
    <div className="relative min-h-0 flex-1 overflow-clip rounded-lg bg-card max-sm:min-h-64">
      <section
        ref={surface}
        id={CANVAS}
        aria-label={LAB_WORDS.system}
        // the arrow keys pan it
        tabIndex={0}
        onClick={(event) => {
          const at = aiming ? unitAt(event) : null
          stopAiming()
          if ((event.target as Element).closest('button')) return
          if (at && copying?.length !== 0) {
            // the view would follow the larger system
            hold(false)
            const line = lineUnder(at) ?? undefined
            if (!copying) return onPlace(stepAt(at, false), null, line)
            return putCopies(copying, stepAt(at, false), line)
          }
          setChosen(new Set())
          onSelect(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setChosen(new Set())
            onSelect(null)
          }
          const by = ARROWS[event.key]
          if (by && event.altKey && !event.ctrlKey && !event.metaKey) {
            const focused = movableAt(event.target)
            const keys = chosen.size > 0 ? chosen : new Set(focused === undefined ? [] : [focused])
            // Alt with an arrow turns the page's history in some browsers
            event.preventDefault()
            if (keys.size === 0) return
            hold(false)
            onMove('move', movedBy(stands, keys, { x: -Math.sign(by.x), y: -Math.sign(by.y) }), [...keys].sort().join())
            return
          }
          if (!by || event.altKey || event.ctrlKey || event.metaKey) return
          event.preventDefault()
          change((before) => panned(before, by))
        }}
        {...drag}
        onPointerMove={(event) => {
          drag.onPointerMove(event)
          if (event.pointerType === 'touch') return
          hovering.current = { clientX: event.clientX, clientY: event.clientY }
          if (aiming) setAim(unitAt(event))
        }}
        onPointerLeave={() => (hovering.current = null)}
        className={cn(
          'absolute inset-0 touch-none overflow-clip bg-[radial-gradient(var(--border)_1px,transparent_1px)] outline-ring select-none focus-visible:outline-3 focus-visible:-outline-offset-3',
          aiming ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
        )}
        style={{ backgroundSize: `${dots}px ${dots}px`, backgroundPosition: `${view.x - dots / 2}px ${view.y - dots / 2}px` }}
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
        {ghosts && <canvas ref={ghost} data-copies={ghosts.workers.length} aria-hidden className="pointer-events-none absolute inset-0 size-full opacity-50" />}
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          {layout.labels.map(({ text, of, x, y, width, height }, index) => (
            <p
              key={index}
              title={of === 'loose' ? LAB_WORDS.loose([text]) : of === 'waiting' ? LAB_WORDS.waiting.pointed : text}
              // a part's press says its name
              aria-hidden={of === 'name' || undefined}
              className={cn(
                'absolute flex items-center',
                of === 'name'
                  ? 'justify-center text-body font-semibold'
                  : cn('justify-end text-meta transition-opacity', of === 'loose' ? 'text-destructive' : of === 'waiting' ? 'text-(--lab-active)' : 'text-muted-foreground'),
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
                data-moves={keyOf({ of: 'worker', id })}
                type="button"
                tabIndex={-1}
                aria-hidden
                title={LAB_WORDS.uses([tier])}
                onClick={({ shiftKey }) => (shiftKey ? toggle(keyOf({ of: 'worker', id })) : open({ of: 'worker', id }))}
                className="absolute cursor-pointer rounded-full hover:bg-foreground/8"
                style={{ left: at.x - radius, top: at.y - radius, width: radius * 2, height: radius * 2 }}
              />
            )),
          )}
          {places.map(({ part, box }) => (
            <button
              key={keyOf(part)}
              id={`part-${keyOf(part)}`}
              data-moves={movableOf(part)}
              data-pulls={part.of === 'output' ? JSON.stringify({ source: part.id, from: null }) : undefined}
              data-selected={chosen.has(keyOf(part)) || undefined}
              type="button"
              aria-label={says(part)}
              // says what the dot means to a pointer too
              title={says(part)}
              aria-pressed={selected !== null && keyOf(selected) === keyOf(part)}
              onClick={({ shiftKey }) => (shiftKey ? toggle(movableOf(part)) : open(part))}
              onDoubleClick={({ currentTarget, clientY, shiftKey }) => {
                // the name stands at the top of the press
                const down = (clientY - currentTarget.getBoundingClientRect().top) / view.scale
                if (part.of === 'worker' && !shiftKey && down <= NAME.height) onName(part.id)
              }}
              onFocus={(event) => {
                // a press is under the pointer already, and would move with it
                if (event.currentTarget.matches(':focus-visible'))
                  change((before) => revealing(before, box, size))
              }}
              className="absolute cursor-pointer rounded-md hover:bg-foreground/8 aria-pressed:outline-2 data-selected:bg-primary/12 aria-pressed:outline-offset-1 aria-pressed:outline-primary"
              style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
            />
          ))}
          {layout.inputs.map(({ id, at }) => handle(`input ${id}`, { source: id, from: null }, at, 12, { of: 'input', id }))}
          {layout.workers.map(
            ({ id, output }) =>
              // a value there is pulled by its own press
              !resting.has(id) && handle(`worker ${id}`, { source: id, from: null }, output, 14, { of: 'worker', id }),
          )}
          {/* a pointer's way to the code a connection waits for */}
          <svg aria-hidden className="pointer-events-none absolute size-px overflow-visible">
            {layout.connections.map(
              ({ worker, input, waits, route }) =>
                waits !== undefined && (
                  <path
                    key={`${worker} ${input}`}
                    data-waiting={waits}
                    d={pathOf(route)}
                    onClick={(event) => {
                      event.stopPropagation()
                      open({ of: 'worker', id: worker! })
                    }}
                    className="cursor-pointer fill-none stroke-transparent"
                    style={{ pointerEvents: 'stroke' }}
                    strokeWidth={12}
                  >
                    <title>{LAB_WORDS.waiting.pointed}</title>
                  </path>
                ),
            )}
          </svg>
          {layout.connections.map(({ source, worker, input, waits }) => {
            const { at } = ends.find(({ end }) => sameEnd(end, { worker, input }))!
            const part: Part = worker === null ? { of: 'answer', id: '' } : { of: 'worker', id: worker }
            return handle(`end ${worker} ${input}`, { source, from: { worker, input } }, { x: at.x - 3, y: at.y }, 8, part, waits === undefined ? undefined : LAB_WORDS.waiting.pointed)
          })}
          {aim && !copying && (
            <span
              data-aim
              className="pointer-events-none absolute h-[62px] w-[74px] rounded-md border-2 border-dashed border-(--lab-active)"
              style={{ left: stepAt(aim, false).x * GRID - 37, top: stepAt(aim, false).y * GRID - 31 }}
            />
          )}
          {pluses.map(({ id, at }) => (
            <span
              key={id}
              data-plus={id}
              className={cn(
                'pointer-events-none absolute grid size-[18px] place-items-center rounded-full border bg-card',
                outcome?.adds?.worker === id && 'border-(--lab-active) text-(--lab-active)',
              )}
              style={{ left: at.x - 9, top: at.y - 9 }}
            >
              <Plus className="size-3" />
            </span>
          ))}
          {pulled &&
            openTo(system, pulled, ends).map(({ end, at }) => (
              <span
                key={`${end.worker} ${end.input}`}
                data-open
                className="pointer-events-none absolute size-4 rounded-full border-2 border-(--lab-active)"
                style={{ left: at.x - 8, top: at.y - 8 }}
              />
            ))}
        </div>
        {inserting && pointer && (
          <Hint at={{ x: pointer.x * view.scale + view.x, y: pointer.y * view.scale + view.y }} size={size}>
            {inserting.says}
          </Hint>
        )}
        {pulled && outcome?.says && (
          <Hint at={{ x: pulled.at.x * view.scale + view.x, y: pulled.at.y * view.scale + view.y }} size={size}>
            {outcome.says}
          </Hint>
        )}
      </section>
      <DropdownMenu open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DropdownMenuTrigger
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none absolute size-px"
          style={asking ? { left: asking.at.x * view.scale + view.x, top: asking.at.y * view.scale + view.y } : undefined}
        />
        <DropdownMenuContent
          aria-label={LAB_WORDS.place.here}
          // clear of the pointer, which would choose the row it lies on
          sideOffset={14}
          onCloseAutoFocus={(event) => {
            // to the canvas, unless the new function's name has it
            event.preventDefault()
            if (document.activeElement === document.body) surface.current?.focus()
          }}
        >
          <DropdownMenuItem onSelect={() => asking && onPlace(stepAt(asking.at, true), asking.source)}>
            {LAB_WORDS.place.function}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1 bg-card">
        <Button
          variant="outline"
          title={LAB_WORDS.place.start}
          aria-pressed={aiming?.copies === null}
          className="aria-pressed:border-(--lab-active) aria-pressed:text-(--lab-active)"
          onClick={({ detail }) => {
            // a key's press names no place
            if (detail === 0) return placeFree()
            if (aiming?.copies === null) stopAiming()
            else setAiming({ copies: null })
          }}
        >
          {LAB_WORDS.place.function}
        </Button>
        <Button variant="outline" size="icon" aria-label={LAB_WORDS.zoomOut} title={LAB_WORDS.zoomOut} onClick={() => zoom(1 / ZOOM)}>
          <Minus />
        </Button>
        <Button variant="outline" size="icon" aria-label={LAB_WORDS.zoomIn} title={LAB_WORDS.zoomIn} onClick={() => zoom(ZOOM)}>
          <Plus />
        </Button>
        <Button variant="outline" onClick={fit}>
          {LAB_WORDS.fit}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            onMove('tidy', arranged(system, LAB_WORDS.answer, tiers))
            fit()
          }}
        >
          {LAB_WORDS.tidy}
        </Button>
        {(
          [
            [Undo2, LAB_WORDS.undoes(changes.undo), changes.undo, history.undo],
            [Redo2, LAB_WORDS.redoes(changes.redo), changes.redo, history.redo],
          ] as const
        ).map(([Icon, label, change, act], index) => (
          <Button
            key={index}
            variant="outline"
            size="icon"
            aria-label={label}
            title={label}
            // keeps the focus, which a disabled press would lose
            aria-disabled={change === null}
            className="aria-disabled:opacity-50"
            onClick={act}
          >
            <Icon />
          </Button>
        ))}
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

// below the pointer and right of it, since the line and the inputs' names are on
// its left. On the other side where the canvas ends
const Hint = ({ at, size, children }: { at: Point; size: Size; children: string }) => (
  <p
    data-hint
    className="pointer-events-none absolute rounded-md border bg-card px-2 py-1 text-meta whitespace-nowrap"
    style={{
      ...(at.x < size.width - 280 ? { left: at.x + 14 } : { right: size.width - at.x + 14 }),
      ...(at.y < size.height - 60 ? { top: at.y + 14 } : { bottom: size.height - at.y + 14 }),
    }}
  >
    {children}
  </p>
)

// the points as `drawConnection` joins them
const pathOf = (route: Point[]) =>
  route
    .map(({ x, y }, index) => {
      if (index === 0) return `M${x} ${y}`
      const middle = (route[index - 1].x + x) / 2
      return index % 2 ? `L${x} ${y}` : `C${middle} ${route[index - 1].y} ${middle} ${y} ${x} ${y}`
    })
    .join('')

const without = (layout: Layout, end: End): Layout => ({
  ...layout,
  connections: layout.connections.filter((each) => !sameEnd(each, end)),
  workers: layout.workers.map((worker) => ({
    ...worker,
    ports: worker.ports.map((port) => (sameEnd({ worker: worker.id, input: port.input }, end) ? { ...port, source: null } : port)),
  })),
})

// what a worker's inputs show by their rings and crosses alone
function wanting(ports: Port[]) {
  const names = (which: (port: Port) => boolean) => ports.filter(which).map(({ input }) => input)
  const empty = names(({ source, optional }) => source === null && !optional)
  const loose = names((port) => port.loose && port.waits === undefined)
  const waiting = ports.flatMap(({ waits }) => waits ?? [])
  return [
    empty.length > 0 && LAB_WORDS.unconnected(empty),
    waiting.length > 0 && LAB_WORDS.waiting.named(waiting),
    loose.length > 0 && LAB_WORDS.loose(loose),
  ]
}

// the dots move and grow with the system, and double their step rather than
// crowd or thin out. A part stands on one, which its tile centres
const dotStep = (scale: number) => GRID * scale * 2 ** -Math.round(Math.log2(scale))

// answers whether a function is still fading, so the next frame differs
function draw(
  canvas: HTMLCanvasElement,
  colours: Colours,
  layout: Layout,
  line: { from: Point; to: Point } | null,
  // the connection a function would be inserted into
  taking: Route | null,
  view: View,
  size: Size,
  shown: Shown,
  resting: ReadonlySet<string>,
  clock: number,
  travelling: Travelling[],
  moves: boolean,
): boolean {
  const g = canvas.getContext('2d')
  if (!g) return false
  const { workers, inputs, latest } = shown
  const density = view.scale * devicePixelRatio
  canvas.width = size.width * devicePixelRatio
  canvas.height = size.height * devicePixelRatio
  g.setTransform(density, 0, 0, density, view.x * devicePixelRatio, view.y * devicePixelRatio)
  const pen: Pen = { g, colours, scale: density }
  const traces = tracesOf(latest)
  let fading = false
  for (const { ports } of layout.workers) drawRail(pen, ports.filter(({ loose }) => !loose).map(({ at }) => at))
  for (const { ports } of layout.workers)
    for (const { source, optional, at } of ports) if (source === null) drawRing(pen, at, optional)
  for (const { route, loose, waits } of layout.connections)
    if (waits === undefined) drawConnection(pen, route, loose)
    else drawWaiting(pen, route)
  if (taking) drawTaking(pen, taking)
  for (const { id } of layout.workers) drawStart(pen, startOf(layout, id))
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
    drawWorker(pen, at, { failed, lit }, workers[id], view.scale)
    // a failed worker's trace holds a null output, which is no value
    if (trace && resting.has(id)) drawItem(pen, output, shapeOf(trace.output), false, layout.inputs.length + index)
  })
  const sources = [...layout.inputs, ...layout.workers].map(({ id }) => id)
  const answering = answeringOf(latest)
  if (answering) drawItem(pen, layout.answer, shapeOf(answering.output), false, sources.indexOf(answering.worker))
  for (const { source, value, at, moving } of travelling)
    drawItem(pen, at, shapeOf(value), moving, sources.indexOf(source))
  if (line) drawPulled(pen, line.from, line.to)
  return fading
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
