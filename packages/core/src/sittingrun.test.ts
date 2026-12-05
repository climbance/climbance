import { describe, expect, it } from 'vitest';

import {
  beginSitting,
  clockState,
  moveSitting,
  PracticeClock,
  sittingControls,
  runSamples,
  submitToSitting,
  touchSitting,
  type components,
  type EngineClient,
} from './index';

type Sitting = components['schemas']['Sitting'];

const sitting = (over: Partial<Sitting> = {}): Sitting =>
  ({ id: 's1', clock_started_at: null, ended_at: null, pauses: [], ...over }) as Sitting;

// a client answering each path it is asked by, and keeping the calls in order
function fake(answers: Record<string, unknown>) {
  const calls: string[] = [];
  const answer = (path: string) => {
    calls.push(path);
    const data = answers[path];
    return Promise.resolve(data === undefined ? { error: { detail: `no ${path}` } } : { data });
  };
  const client = { POST: answer, GET: answer } as unknown as EngineClient;
  return { client, calls };
}

const now = () => 7;

describe('practice clock visibility', () => {
  const started = '2026-11-11T10:00:00Z';
  const running = sitting({ clock_started_at: started });
  const paused = sitting({
    clock_started_at: started,
    pauses: [{ at: '2026-11-11T10:05:00Z', until: null }],
  });

  it('finishes the automatic pause before resuming on a quick return', async () => {
    const clock = new PracticeClock();
    let finishPause!: () => void;
    const pausePending = new Promise<void>((resolve) => { finishPause = resolve; });
    const calls: string[] = [];
    const move = async (to: 'pause' | 'resume') => {
      calls.push(to);
      if (to === 'pause') await pausePending;
      const reading = { sitting: to === 'pause' ? paused : running, elapsedSec: 300, at: now() };
      clock.accept(reading);
      return reading;
    };
    const leaving = clock.visibility(true, running, move);
    const returning = clock.visibility(false, running, move);

    await Promise.resolve();
    expect(calls).toEqual(['pause']);
    finishPause();
    await Promise.all([leaving, returning]);
    expect(calls).toEqual(['pause', 'resume']);
  });

  it('leaves an untimed or manually paused sitting alone', async () => {
    const clock = new PracticeClock();
    const move = async () => { throw new Error('unexpected move'); };
    await clock.visibility(true, sitting(), move);
    await clock.visibility(true, paused, move);
    await clock.visibility(false, paused, move);
  });

  it('does not resume a pause the server refused', async () => {
    const clock = new PracticeClock();
    const calls: string[] = [];
    const move = async (to: 'pause' | 'resume') => {
      calls.push(to);
      clock.accept({ sitting: paused, elapsedSec: 300, at: now() });
      return null;
    };
    await clock.visibility(true, running, move);
    await clock.visibility(false, paused, move);
    expect(calls).toEqual(['pause']);
  });
});

describe("the sitting's controls", () => {
  it('offers one clock press by state, and End only on a sitting that exists', () => {
    expect(sittingControls(clockState(null), null)).toEqual({
      clock: { to: 'start', label: 'Start' },
      end: false,
      touch: false,
    });
    const running = sitting({ clock_started_at: '2026-11-11T10:00:00Z' });
    expect(sittingControls(clockState(running), 's1').clock).toEqual({ to: 'pause', label: 'Pause' });
    const paused = sitting({
      clock_started_at: '2026-11-11T10:00:00Z',
      pauses: [{ at: '2026-11-11T10:05:00Z', until: null }],
    } as Partial<Sitting>);
    expect(sittingControls(clockState(paused), 's1').clock).toEqual({ to: 'resume', label: 'Resume' });
  });

  it('offers nothing on an ended sitting, and stops touching it', () => {
    const ended = sitting({ ended_at: '2026-11-11T11:00:00Z' });
    expect(sittingControls(clockState(ended), 's1')).toEqual({ clock: null, end: false, touch: false });
  });
});

describe("the sitting's requests", () => {
  it('mints the sitting before a start that finds none', async () => {
    const { client, calls } = fake({
      '/api/problems/{problem_id}/sittings': { sitting: sitting({ id: 'new' }), elapsed_sec: null },
      '/api/sittings/{sitting_id}/start': { sitting: sitting({ id: 'new' }), elapsed_sec: 0 },
    });
    const moved = await moveSitting(client, 'p1', 'web', null, 'start', now);
    expect(calls).toEqual(['/api/problems/{problem_id}/sittings', '/api/sittings/{sitting_id}/start']);
    expect(moved.ok && moved.value).toMatchObject({ elapsedSec: 0, at: 7 });
    expect(moved.minted?.sitting.id).toBe('new');
  });

  it('refuses a pause where no sitting runs, asking nothing of the engine', async () => {
    const { client, calls } = fake({});
    const moved = await moveSitting(client, 'p1', 'web', null, 'pause', now);
    expect(moved.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('names the minted sitting even where the move after it is refused', async () => {
    const { client } = fake({
      '/api/problems/{problem_id}/sittings': { sitting: sitting({ id: 'new' }), elapsed_sec: null },
    });
    const moved = await moveSitting(client, 'p1', 'web', null, 'start', now);
    expect(moved.ok).toBe(false);
    expect(moved.minted?.sitting.id).toBe('new');
  });

  it("reads a submission's elapsed time from the attempt it minted", async () => {
    const { client } = fake({
      '/api/sittings/{sitting_id}/submissions': {
        sitting: sitting({ ended_at: '2026-11-11T11:00:00Z' }),
        attempt: { time_to_solve_sec: 42 },
      },
    });
    const sent = await submitToSitting(client, 'p1', 'web', 's1', { code: 'x', restored: false }, now);
    expect(sent.ok && sent.value.moved.elapsedSec).toBe(42);
  });

  it('mints the sitting before a sample run that finds none', async () => {
    const { client, calls } = fake({
      '/api/problems/{problem_id}/sittings': { sitting: sitting({ id: 'new' }), elapsed_sec: null },
      '/api/sittings/{sitting_id}/sample-runs': { run: { id: 'r1' }, samples: [] },
    });
    const ran = await runSamples(client, 'p1', 'web', null, 'x', now);
    expect(calls).toEqual(['/api/problems/{problem_id}/sittings', '/api/sittings/{sitting_id}/sample-runs']);
    expect(ran.ok && ran.value.run.id).toBe('r1');
    expect(ran.minted?.sitting.id).toBe('new');
  });

  it("reports a thrown refusal by the engine's own sentence", async () => {
    /** The phone's client throws an error carrying `detail`; the sitting shows that, not the raw body. */
    const thrown = Object.assign(new Error('/sittings 503: {...}'), { detail: 'the sandbox failed on this run' });
    const client = { POST: () => Promise.reject(thrown) } as unknown as EngineClient;
    const sent = await submitToSitting(client, 'p1', 'web', 's1', { code: 'x', restored: false }, now);
    expect(sent).toEqual({ ok: false, refused: 'the sandbox failed on this run' });
  });

  it('reports a refusal in words rather than throwing', async () => {
    const { client } = fake({});
    const begun = await beginSitting(client, 'p1', 'web', now);
    expect(begun).toEqual({ ok: false, refused: expect.any(String) });
    const touched = await touchSitting(client, 's1', now);
    expect(touched.ok).toBe(false);
  });
});
