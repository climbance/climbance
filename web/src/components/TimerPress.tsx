import {
  CLOCK_IS_PAUSED,
  CLOCK_SOLVED,
  CLOCK_PAUSED,
  CLOCK_RUNNING,
  timerControls,
  timerLabel,
  timerState,
  type TimerMove,
} from '@climb/core'
import { Clock } from 'lucide-react'

import type { Timer } from '@/api/client'
import { ElapsedClock } from '@/components/ElapsedClock'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

// the toolbar's timer: Start timer before it runs, then the clock itself,
// whose menu pauses and stops it, and after a solve the time to solve, whose
// menu starts another: `web-app/pages/problems/problem/screen.md`
export function TimerPress({
  timer,
  clock,
  solvedSec,
  onMove,
  disabled,
}: {
  timer: Timer | null
  clock: { elapsedSec: number | null; at: number }
  solvedSec: number | null
  onMove: (to: TimerMove) => void
  disabled: boolean
}) {
  const state = timerState(timer)
  const controls = timerControls(timer)
  const held = state.none && solvedSec !== null
  if (state.none && !held)
    return (
      <Button variant="outline" size="sm" onClick={() => onMove(controls[0].to)} disabled={disabled}>
        {timerLabel(controls[0].label)}
      </Button>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={held ? CLOCK_SOLVED : state.running ? CLOCK_RUNNING : CLOCK_IS_PAUSED}
          disabled={disabled}
          className={cn(
            'font-mono font-semibold tabular-nums',
            state.running ? 'text-clock-running' : 'text-muted-foreground',
          )}
        >
          <Clock aria-hidden />
          <ElapsedClock
            elapsedSec={held ? solvedSec : clock.elapsedSec}
            receivedAt={clock.at}
            running={state.running}
            className="text-meta"
          />
          {state.paused && <span className="font-sans font-normal">{CLOCK_PAUSED}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {controls.map((one) => (
          <DropdownMenuItem key={one.to} onSelect={() => onMove(one.to)}>
            {timerLabel(one.label)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
