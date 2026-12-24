import { LAB_WORDS } from '@climb/core'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { LabStarter, LabSystem } from '@/api/client'
import type { Answered } from '@/lab/compare'
import { layoutSystem, type Layout } from '@/lab/layout'
import {
  coloursOf,
  drawConnection,
  drawItem,
  drawRail,
  drawWorker,
  type Pen,
  type WorkerState,
} from '@/lab/parts'
import { shapeOf } from '@/lab/shape'
import { cn } from '@/lib/utils'

// a worker is 64 units wide: never under 48 px, where its marks blur
const LEAST = 0.75
const MOST = 1.2

type Shown = { workers: Record<string, string>; inputs: LabStarter['inputs']; latest?: Answered }

// the system on a canvas, its names in HTML over it: `web-app/pages/lab/README.md`
export function Diagram({ system, ...shown }: { system: LabSystem } & Shown) {
  const layout = useMemo(() => layoutSystem(system, LAB_WORDS.answer), [system])
  const { ref, scale } = useFit(layout)
  const canvas = useRef<HTMLCanvasElement>(null)
  const theme = useThemeChange()
  const { workers, inputs, latest } = shown
  useEffect(() => {
    if (canvas.current) draw(canvas.current, layout, scale, { workers, inputs, latest })
  }, [layout, scale, theme, workers, inputs, latest])
  return (
    <section
      ref={ref}
      aria-label={LAB_WORDS.system}
      className="flex h-full overflow-auto rounded-lg bg-card bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[1rem_1rem] bg-local"
    >
      {/* auto margins centre a small system and leave a large one reachable */}
      <div
        className="relative m-auto shrink-0"
        style={{ width: layout.width * scale, height: layout.height * scale }}
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
        <div className="absolute top-0 left-0 origin-top-left" style={{ transform: `scale(${scale})` }}>
          {layout.labels.map(({ text, of, x, y, width, height }, index) => (
            <p
              key={index}
              title={text}
              className={cn(
                'absolute truncate',
                of === 'name'
                  ? 'text-center text-body font-semibold'
                  : 'text-right text-meta text-muted-foreground',
              )}
              style={{ left: x, top: y, width, height }}
            >
              {text}
            </p>
          ))}
        </div>
      </div>
    </section>
  )
}

function draw(canvas: HTMLCanvasElement, layout: Layout, scale: number, { workers, inputs, latest }: Shown) {
  const g = canvas.getContext('2d')
  if (!g) return
  const density = scale * devicePixelRatio
  canvas.width = layout.width * density
  canvas.height = layout.height * density
  g.scale(density, density)
  const pen: Pen = { g, colours: coloursOf(canvas.parentElement!), scale: density }
  const traces = new Map(latest?.run.traces.map((trace) => [trace.worker, trace]))
  for (const { ports } of layout.workers) drawRail(pen, ports)
  for (const { route } of layout.connections) drawConnection(pen, route)
  // an input typed as unreadable JSON has no value, and draws as anything else
  layout.inputs.forEach(({ name, at }, seed) => drawItem(pen, at, shapeOf(inputs[name]), false, seed))
  layout.workers.forEach(({ name, at, output }, index) => {
    const trace = traces.get(name)
    const failed = trace?.error != null
    const state: WorkerState = failed ? 'failed' : trace ? 'done' : 'idle'
    drawWorker(pen, at, state, workers[name], scale)
    // a failed worker's trace holds a null output, which is no value
    if (trace && !failed)
      drawItem(pen, output ?? layout.answer, shapeOf(trace.output), false, layout.inputs.length + index)
  })
}

// the scale at which the whole system fits, within the two bounds
function useFit({ width, height }: Layout) {
  const ref = useRef<HTMLElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    // the outer size: a scrollbar appearing would otherwise change the fit
    const fit = () => {
      if (host.offsetWidth === 0) return
      const whole = Math.min(host.offsetWidth / width, host.offsetHeight / height)
      setScale(Math.min(MOST, Math.max(LEAST, whole)))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(host)
    return () => observer.disconnect()
  }, [width, height])
  return { ref, scale }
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
