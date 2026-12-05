import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import { CLOCK_PAUSE, CLOCK_RESUME, CLOCK_START, clockState, type ClockMove, type ClockState } from './sitting';

// a sitting's controller, for every platform: the requests that mint it, move
// its clock, submit to it and read it back, and what the clock's presses
// offer. Each platform holds the result in its own state and times its own
// touches: `flows/drill-loop.md`

type Sitting = components['schemas']['Sitting'];
type Submitted = components['schemas']['Submitted'];
export type Tested = components['schemas']['Tested'];

/** The sitting as the engine last read it, with when the platform received that reading. */
export interface Moved {
  sitting: Sitting;
  elapsedSec: number | null;
  at: number;
}

/** Orders clock requests and keeps the latest reading available between renders. */
export class PracticeClock {
  private reading: Moved | null = null;
  private pending = Promise.resolve();
  private autoPause: { id: string; at: string } | null = null;

  get latest(): Moved | null {
    return this.reading;
  }

  accept(reading: Moved): void {
    this.reading = reading;
  }

  run<T>(action: () => Promise<T>): Promise<T> {
    const done = this.pending.then(action);
    this.pending = done.then(() => {}, () => {});
    return done;
  }

  visibility(
    hidden: boolean,
    initial: Sitting | null,
    move: (to: 'pause' | 'resume', id: string) => Promise<Moved | null>,
  ): Promise<void> {
    return this.run(async () => {
      const sitting = this.latest?.sitting ?? initial;
      if (!sitting) return;
      const state = clockState(sitting);
      if (hidden && state.running) {
        const paused = await move('pause', sitting.id);
        const at = paused?.sitting.pauses?.at(-1)?.at;
        this.autoPause = at ? { id: sitting.id, at } : null;
      } else if (!hidden) {
        const ownPause =
          this.autoPause?.id === sitting.id && this.autoPause.at === sitting.pauses?.at(-1)?.at;
        this.autoPause = null;
        if (ownPause && state.paused && !state.ended) await move('resume', sitting.id);
      }
    });
  }
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; refused: string };

// a reading touches the sitting, well under the 45 minutes an untouched
// sitting is ended at: `api/sitting.md`
export const TOUCH_MS = 10 * 60 * 1000;

/** What the sitting's bar offers: the clock's one press, End, and whether the platform keeps touching it. */
export interface SittingControls {
  clock: { to: 'start' | 'resume' | 'pause'; label: string } | null;
  end: boolean;
  touch: boolean;
}

/**
 * One press for the clock: it starts a clock that never ran, resumes a paused
 * one and pauses a running one. End needs a sitting to end, and an ended
 * sitting offers neither and is touched no more.
 */
export function sittingControls(state: ClockState, sittingId: string | null): SittingControls {
  if (state.ended) return { clock: null, end: false, touch: false };
  const clock = state.unstarted
    ? { to: 'start' as const, label: CLOCK_START }
    : state.paused
      ? { to: 'resume' as const, label: CLOCK_RESUME }
      : { to: 'pause' as const, label: CLOCK_PAUSE };
  return { clock, end: sittingId !== null, touch: sittingId !== null };
}

const reading = (sitting: Sitting, elapsedSec: number | null, now: number): Moved => ({ sitting, elapsedSec, at: now });

async function attempt<T>(run: () => Promise<Outcome<T>>): Promise<Outcome<T>> {
  try {
    return await run();
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}

/** The first clock press, test run or submission mints the sitting it runs in, named by its device. */
export function beginSitting(
  client: EngineClient,
  problemId: string,
  device: string,
  now: () => number,
  assistance?: 'assisted',
): Promise<Outcome<Moved>> {
  return attempt(async () => {
    const { data, error } = await client.POST('/api/problems/{problem_id}/sittings', {
      params: { path: { problem_id: problemId } },
      body: { device, assistance },
    });
    return data
      ? { ok: true, value: reading(data.sitting, data.elapsed_sec, now()) }
      : { ok: false, refused: described(error) };
  });
}

/**
 * Moves the clock, minting the sitting first where a start finds none. The
 * minted sitting is returned beside the move, so a refused start still names it.
 */
export function moveSitting(
  client: EngineClient,
  problemId: string,
  device: string,
  sittingId: string | null,
  to: ClockMove,
  now: () => number,
): Promise<Outcome<Moved> & { minted?: Moved }> {
  return attempt(async () => {
    let id = sittingId;
    let minted: Moved | undefined;
    if (id === null) {
      if (to !== 'start') return { ok: false, refused: 'no sitting to move' };
      const begun = await beginSitting(client, problemId, device, now);
      if (!begun.ok) return begun;
      minted = begun.value;
      id = begun.value.sitting.id;
    }
    const params = { params: { path: { sitting_id: id } } };
    const { data, error } =
      to === 'start'
        ? await client.POST('/api/sittings/{sitting_id}/start', params)
        : to === 'pause'
          ? await client.POST('/api/sittings/{sitting_id}/pause', params)
          : to === 'resume'
            ? await client.POST('/api/sittings/{sitting_id}/resume', params)
            : await client.POST('/api/sittings/{sitting_id}/end', params);
    if (data) return { ok: true, value: reading(data.sitting, data.elapsed_sec, now()), minted };
    return { ok: false, refused: described(error), minted };
  });
}

type Minting = { ok: true; id: string; minted?: Moved } | { ok: false; refused: string };

async function sittingFor(
  client: EngineClient,
  problemId: string,
  device: string,
  sittingId: string | null,
  now: () => number,
): Promise<Minting> {
  if (sittingId !== null) return { ok: true, id: sittingId };
  const begun = await beginSitting(client, problemId, device, now);
  return begun.ok ? { ok: true, id: begun.value.sitting.id, minted: begun.value } : begun;
}

/** A submission, minting the sitting where none runs. */
export function submitToSitting(
  client: EngineClient,
  problemId: string,
  device: string,
  sittingId: string | null,
  body: { code: string; restored: boolean },
  now: () => number,
): Promise<Outcome<{ submitted: Submitted; moved: Moved }> & { minted?: Moved }> {
  return attempt(async () => {
    const seated = await sittingFor(client, problemId, device, sittingId, now);
    if (!seated.ok) return seated;
    const { id, minted } = seated;
    const { data, error } = await client.POST('/api/sittings/{sitting_id}/submissions', {
      params: { path: { sitting_id: id } },
      body,
    });
    if (!data) return { ok: false, refused: described(error), minted };
    return {
      ok: true,
      value: { submitted: data, moved: reading(data.sitting, data.attempt.time_to_solve_sec ?? null, now()) },
      minted,
    };
  });
}

/** The code on the cases the user chose, minting the sitting where none runs, and no attempt. */
export function runTests(
  client: EngineClient,
  problemId: string,
  device: string,
  sittingId: string | null,
  code: string,
  cases: unknown[][],
  now: () => number,
): Promise<Outcome<Tested> & { minted?: Moved }> {
  return attempt(async () => {
    const seated = await sittingFor(client, problemId, device, sittingId, now);
    if (!seated.ok) return seated;
    const { id, minted } = seated;
    const { data, error } = await client.POST('/api/sittings/{sitting_id}/test-runs', {
      params: { path: { sitting_id: id } },
      body: { code, cases },
    });
    return data ? { ok: true, value: data, minted } : { ok: false, refused: described(error), minted };
  });
}

/** Reads the sitting back, which touches it, so a solver thinking keeps it running. */
export function touchSitting(client: EngineClient, sittingId: string, now: () => number): Promise<Outcome<Moved>> {
  return attempt(async () => {
    const { data, error } = await client.GET('/api/sittings/{sitting_id}', {
      params: { path: { sitting_id: sittingId } },
    });
    return data
      ? { ok: true, value: reading(data.sitting, data.elapsed_sec, now()) }
      : { ok: false, refused: described(error) };
  });
}
