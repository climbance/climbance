import { describe, expect, it } from 'vitest';

import { moveTimer, runTests, submitPractice, timedAfter, timerControls, type components, type EngineClient } from './index';

type Timer = components['schemas']['Timer'];

const timer = (over: Partial<Timer> = {}): Timer =>
  ({ id: 't1', started_at: '2026-11-11T10:00:00Z', stopped_at: null, pauses: [], ...over }) as Timer;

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

describe("the timer's presses", () => {
  it('offers Start where none runs, else Pause or Resume beside Stop', () => {
    expect(timerControls(null)).toEqual([{ to: 'start', label: 'Start' }]);
    expect(timerControls(timer()).map((one) => one.to)).toEqual(['pause', 'stop']);
    const paused = timer({ pauses: [{ at: '2026-11-11T10:05:00Z', until: null }] });
    expect(timerControls(paused).map((one) => one.to)).toEqual(['resume', 'stop']);
    expect(timerControls(timer({ stopped_at: '2026-11-11T10:30:00Z' }))).toEqual([{ to: 'start', label: 'Start' }]);
  });
});

describe('the practice requests', () => {
  it('starts a timer on the problem and reads its elapsed time', async () => {
    const { client, calls } = fake({ '/api/problems/{problem_id}/timer': { timer: timer(), elapsed_sec: 0 } });
    const moved = await moveTimer(client, 'p1', 'web', null, 'start', now);
    expect(calls).toEqual(['/api/problems/{problem_id}/timer']);
    expect(moved.ok && moved.value).toMatchObject({ elapsedSec: 0, at: 7 });
  });

  it('reads a stopped timer as none', async () => {
    const stopped = timer({ stopped_at: '2026-11-11T10:30:00Z' });
    const { client } = fake({ '/api/timers/{timer_id}/stop': { timer: stopped, elapsed_sec: 1800 } });
    const moved = await moveTimer(client, 'p1', 'web', timer(), 'stop', now);
    expect(moved.ok && moved.value).toEqual({ timer: null, elapsedSec: null, at: 7 });
  });

  it('refuses a pause where no timer runs, asking nothing of the engine', async () => {
    const { client, calls } = fake({});
    expect((await moveTimer(client, 'p1', 'web', null, 'pause', now)).ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('sends a submission and a test run to the problem, or to the stored sitting the page holds', async () => {
    const { client, calls } = fake({
      '/api/problems/{problem_id}/submissions': { attempt: { id: 'a1' } },
      '/api/sittings/{sitting_id}/test-runs': { run: { id: 'r1' }, cases: [] },
    });
    const sent = await submitPractice(client, 'p1', null, { code: 'x', restored: false });
    const ran = await runTests(client, 'p1', 's1', 'x', [[1]]);
    expect(calls).toEqual(['/api/problems/{problem_id}/submissions', '/api/sittings/{sitting_id}/test-runs']);
    expect(sent.ok && sent.value.attempt.id).toBe('a1');
    expect(ran.ok && ran.value.run.id).toBe('r1');
  });

  it("reports a thrown refusal by the engine's own sentence", async () => {
    /** The phone's client throws an error carrying `detail`; the page shows that, not the raw body. */
    const thrown = Object.assign(new Error('/submissions 503: {...}'), { detail: 'the sandbox failed on this run' });
    const client = { POST: () => Promise.reject(thrown) } as unknown as EngineClient;
    const sent = await submitPractice(client, 'p1', null, { code: 'x', restored: false });
    expect(sent).toEqual({ ok: false, refused: 'the sandbox failed on this run' });
  });
});

describe('timedAfter', () => {
  it("takes the submission's timer, its clock at the time to solve", () => {
    const stopped = timer({ stopped_at: '2026-11-11T10:19:07Z' });
    const submitted = { attempt: { time_to_solve_sec: 1147 }, timer: stopped } as never;
    expect(timedAfter(submitted, 5)).toEqual({ timer: stopped, elapsedSec: 1147, at: 5 });
  });

  it('reads an untimed submission as no reading', () => {
    expect(timedAfter({ attempt: { time_to_solve_sec: null }, timer: null } as never, 5)).toBeNull();
  });
});
