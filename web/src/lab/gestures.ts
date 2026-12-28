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

import type { Box } from '@/lab/layout'
import type { Point } from '@/lab/parts'
import { fitted, kept, opening, panned, zoomed, type Size, type View } from '@/lab/view'

type Change = (to: (before: View) => View) => void

// the opening view and the fitted one follow the canvas's size until the user
// moves the system
export function useView(surface: RefObject<HTMLElement | null>, drawn: Box) {
  // while parts move, the box as it was, so the canvas stays under the pointer
  const [still, setStill] = useState<Box | null>(null)
  const layout = still ?? drawn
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
  const hold = useCallback(
    (on: boolean) => {
      setStill(on ? layout : null)
      setChosen((before) => viewOf(before, layout, size))
    },
    [layout, size],
  )
  return { view, size, change, hold, fit: () => setChosen('fitted') }
}

function viewOf(chosen: View | 'opening' | 'fitted', system: Box, canvas: Size): View {
  if (chosen === 'opening') return opening(system, canvas)
  return chosen === 'fitted' ? fitted(system, canvas) : kept(chosen, system, canvas)
}

// how far a pointer moves before a press becomes a drag
const SLACK = { mouse: 4, touch: 10 }

// the part a pointer or the focus is on, by its key
export const movableAt = (target: EventTarget) => (target as Element).closest<HTMLElement>('[data-moves]')?.dataset.moves

// what a drag takes hold of: a part by its key, or what `data-pulls` names
export type Grip = { part: string } | { pull: string }

function gripAt(target: EventTarget): Grip | null {
  const pull = (target as Element).closest<HTMLElement>('[data-pulls]')?.dataset.pulls
  if (pull !== undefined) return { pull }
  const part = movableAt(target)
  return part === undefined ? null : { part }
}

// how a drag that starts on a part is followed, in the system's units: how far
// the pointer went, and where it is
export type Mover = {
  start: (grip: Grip) => void
  to: (by: Point, at: Point) => void
  end: (kept: boolean) => void
}

// one pointer pans, and two pan and zoom round the point between them. A mouse
// or a pen that starts on a part moves it, or pulls a connection. A pointer is captured once it
// drags: the capture would take a part's click
export function useDrag(change: Change, view: View, mover: Mover) {
  const held = useRef(new Map<number, Point>())
  const dragging = useRef(false)
  // the part pressed, and whether it moves, was put back, or neither yet
  const moving = useRef<{ grip: Grip; pointer: number; from: Point; state: 'pressed' | 'moving' | 'over' } | null>(null)
  const unit = (at: Point): Point => ({ x: (at.x - view.x) / view.scale, y: (at.y - view.y) / view.scale })
  const latest = useRef(mover)
  useEffect(() => void (latest.current = mover))
  const finish = useCallback((kept: boolean) => {
    if (moving.current?.state !== 'moving') return
    moving.current.state = 'over'
    latest.current.end(kept)
  }, [])
  useEffect(() => {
    // before the panel hears the key, which would close the part it shows
    const escaped = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || moving.current?.state !== 'moving') return
      event.preventDefault()
      event.stopPropagation()
      finish(false)
    }
    window.addEventListener('keydown', escaped, true)
    return () => window.removeEventListener('keydown', escaped, true)
  }, [finish])
  const hands = () => {
    const points = [...held.current.values()].slice(0, 2)
    const [one, other = one] = points
    return {
      at: { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 },
      spread: Math.hypot(one.x - other.x, one.y - other.y),
    }
  }
  const release = (event: PointerEvent, kept = false) => {
    held.current.delete(event.pointerId)
    if (moving.current?.pointer !== event.pointerId) return
    finish(kept)
    moving.current = null
  }
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      if (moving.current) return
      held.current.set(event.pointerId, pointIn(event.currentTarget, event))
      dragging.current = held.current.size > 1
      const grip = gripAt(event.target)
      if (grip && event.pointerType !== 'touch' && !dragging.current)
        moving.current = { grip, pointer: event.pointerId, from: unit(pointIn(event.currentTarget, event)), state: 'pressed' }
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
        if (moving.current) {
          moving.current.state = 'moving'
          mover.start(moving.current.grip)
        }
      }
      if (moving.current) {
        const now = unit(to)
        const { from: began, state } = moving.current
        if (state === 'moving') mover.to({ x: now.x - began.x, y: now.y - began.y }, now)
        return
      }
      const before = hands()
      held.current.set(event.pointerId, to)
      const after = hands()
      const by = { x: after.at.x - before.at.x, y: after.at.y - before.at.y }
      const factor = before.spread > 0 && after.spread > 0 ? after.spread / before.spread : 1
      change((view) => zoomed(panned(view, by), after.at, factor))
    },
    // a pointer not captured can leave and be let go elsewhere
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) release(event)
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => release(event, true),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => release(event),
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
