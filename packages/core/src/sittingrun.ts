import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import { CLOCK_PAUSE, CLOCK_RESUME, CLOCK_START, CLOCK_STOP, timerState } from './sitting';

// the practice controller, for every platform: the timer's presses, and the
// submissions and test runs made to the problem, or to a stored sitting where
// the page holds one. Each platform holds the result in its own state:
// `flows/drill-loop.md`

type Timer = components['schemas']['Timer'];
type Submitted = components['schemas']['Submitted'];
export type Tested = components['schemas']['Tested'];

/** The timer as the engine last read it, with when the platform received that reading. */
export interface Timed {
  timer: Timer | null;
  elapsedSec: number | null;
  at: number;
}

/** The timer a submission was made on, as the engine returned it: stopped where the submission solved. */
export function timedAfter(submitted: Submitted, at: number): Timed | null {
  if (!submitted.timer) return null;
  return { timer: submitted.timer, elapsedSec: submitted.attempt.time_to_solve_sec ?? null, at };
}

/** Orders timer requests, so a quick second press waits on the first. */
export class RequestQueue {
  private pending = Promise.resolve();

  run<T>(action: () => Promise<T>): Promise<T> {
    const done = this.pending.then(action);
    this.pending = done.then(() => {}, () => {});
    return done;
  }
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; refused: string };

// a cold sitting's page reads it again, well under the 45 minutes an
// untouched cold sitting is ended at: `api/sitting.md`
export const TOUCH_MS = 10 * 60 * 1000;

export type TimerMove = 'start' | 'pause' | 'resume' | 'stop';

/** The timer's presses: Start where none runs, else Pause or Resume, and Stop. */
export function timerControls(timer: Timer | null): { to: TimerMove; label: string }[] {
  const state = timerState(timer);
  if (state.none) return [{ to: 'start', label: CLOCK_START }];
  return [
    state.paused ? { to: 'resume', label: CLOCK_RESUME } : { to: 'pause', label: CLOCK_PAUSE },
    { to: 'stop', label: CLOCK_STOP },
  ];
}

async function attempt<T>(run: () => Promise<Outcome<T>>): Promise<Outcome<T>> {
  try {
    return await run();
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}

/** One press on the timer. A stopped timer reads as none, so the page offers Start again. */
export function moveTimer(
  client: EngineClient,
  problemId: string,
  device: string,
  timer: Timer | null,
  to: TimerMove,
  now: () => number,
): Promise<Outcome<Timed>> {
  return attempt(async () => {
    if (to !== 'start' && timer === null) return { ok: false, refused: 'no timer runs' };
    const params = { params: { path: { timer_id: timer?.id ?? '' } } };
    const { data, error } =
      to === 'start'
        ? await client.POST('/api/problems/{problem_id}/timer', {
            params: { path: { problem_id: problemId } },
            body: { device },
          })
        : to === 'pause'
          ? await client.POST('/api/timers/{timer_id}/pause', params)
          : to === 'resume'
            ? await client.POST('/api/timers/{timer_id}/resume', params)
            : await client.POST('/api/timers/{timer_id}/stop', params);
    if (!data) return { ok: false, refused: described(error) };
    const stopped = data.timer.stopped_at != null;
    return {
      ok: true,
      value: { timer: stopped ? null : data.timer, elapsedSec: stopped ? null : data.elapsed_sec, at: now() },
    };
  });
}

/** A submission to the problem, or to the stored sitting the page holds. */
export function submitPractice(
  client: EngineClient,
  problemId: string,
  sittingId: string | null,
  body: { code: string; restored: boolean },
): Promise<Outcome<Submitted>> {
  return attempt(async () => {
    const { data, error } =
      sittingId === null
        ? await client.POST('/api/problems/{problem_id}/submissions', {
            params: { path: { problem_id: problemId } },
            body,
          })
        : await client.POST('/api/sittings/{sitting_id}/submissions', {
            params: { path: { sitting_id: sittingId } },
            body,
          });
    return data ? { ok: true, value: data } : { ok: false, refused: described(error) };
  });
}

/** The code on the cases the user chose, minting no attempt. */
export function runTests(
  client: EngineClient,
  problemId: string,
  sittingId: string | null,
  code: string,
  cases: unknown[][],
): Promise<Outcome<Tested>> {
  return attempt(async () => {
    const body = { code, cases };
    const { data, error } =
      sittingId === null
        ? await client.POST('/api/problems/{problem_id}/test-runs', {
            params: { path: { problem_id: problemId } },
            body,
          })
        : await client.POST('/api/sittings/{sitting_id}/test-runs', {
            params: { path: { sitting_id: sittingId } },
            body,
          });
    return data ? { ok: true, value: data } : { ok: false, refused: described(error) };
  });
}
