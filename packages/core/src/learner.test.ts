import { describe, expect, it } from 'vitest';

import { learnerLog, learnerView, queueStart, loadSnapshot, moduleRows, type LearnerLog } from './index';

const mk = (id: string) => ({
  id,
  topic: 't',
  sub: 's1',
  level: 0,
  kind: 'concept',
  prompt: id,
  format: 'choice' as const,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
});
const module = (slug: string) => ({
  slug,
  definition: {
    title: slug.toUpperCase(),
    pass_ratio: 1,
    kinds: ['concept'],
    topic: [{ slug: 't', optional: false, title: 'Types', subs: ['s1'] }],
  },
  questions: [mk(`${slug}1`), mk(`${slug}2`)],
});
const snapshot = loadSnapshot({ format: 6, courses: [module('a'), module('b')] } as never);
const T = '2026-11-10T08:00:00.000Z';
const NOW = Date.parse('2026-11-10T12:00:00.000Z');
const empty = learnerLog([]);
const log = (part: Partial<LearnerLog>): LearnerLog => ({ ...empty, ...part });

describe("the learner's view", () => {
  it('resumes a legacy archived module without losing its answers', () => {
    const previous = log({
      statuses: [{ t: T, course: 'b', status: 'archived' }],
      attempts: [{ t: T, course: 'b', id: 'b1', ok: true }],
    });
    const paused = learnerView(snapshot, previous).board()!;
    const resumed = learnerView(snapshot, {
      ...previous,
      statuses: [...previous.statuses, { t: new Date(NOW).toISOString(), course: 'b', status: 'active' }],
    }).board()!;
    expect(paused.served.map((c) => c.slug)).toEqual(['a']);
    expect(resumed.served.map((c) => c.slug)).toEqual(['a', 'b']);
    expect(moduleRows(paused, NOW).find((r) => r.c.slug === 'b')?.passed).toBe(1);
    expect(moduleRows(resumed, NOW).find((r) => r.c.slug === 'b')?.passed).toBe(1);
  });

  it.each([
    { strict: false }, { strict: true }, { cert: 'a-t-associate' },
  ])('ignores a historical focus when starting practice (%o)', (preference) => {
    const history = learnerLog([
      { kind: 'focus', line: { t: T, course: 'a', topic: 't', sub: 's1', ...preference } },
    ]);
    const start = (records: LearnerLog, mode: 'next' | 'drill') => {
      const learner = learnerView(snapshot, records);
      return queueStart(mode, { course: 'a', topic: 't' }, { ...learner, newLimit: 10 })!.queue.scope;
    };
    expect(new Set(start(history, 'next').map((q) => q.course))).toEqual(new Set(['a', 'b']));
    history.statuses.push({ t: T, course: 'a', status: 'archived' });
    expect(new Set(start(history, 'next').map((q) => q.course))).toEqual(new Set(['b']));
    expect(new Set(start(history, 'drill').map((q) => q.course))).toEqual(new Set(['a']));
  });

  it('builds a board over one module or every one', () => {
    const v = learnerView(snapshot, empty);
    expect(v.board('a')!.courses.map((c) => c.slug)).toEqual(['a']);
    expect(v.board(null)!.courses.map((c) => c.slug)).toEqual(['a', 'b']);
  });

  it("adds today's raises to the daily limit, read at the moment given", () => {
    const v = learnerView(snapshot, log({ settings: [{ t: T, name: 'new_per_day', n: 3 }], raises: [{ t: T, n: 5 }] }));
    expect(v.newPerDay).toBe(3);
    expect(v.limitAt(NOW)).toBe(8);
    expect(v.limitAt(NOW + 24 * 3600_000)).toBe(3);
  });

  it('reads the exam size from its settings record', () => {
    const v = learnerView(
      snapshot,
      log({
        settings: [{ t: T, name: 'exam_size', n: 12 }],
      }),
    );
    expect(v.examSize).toBe(12);
  });
});

describe('the learner before the snapshot', () => {
  it('reads the limit with no catalog', () => {
    const v = learnerView(null, log({ raises: [{ t: T, n: 5 }] }));
    expect(v.catalog).toBeNull();
    expect(v.board(null)).toBeNull();
    expect(v.limitAt(NOW)).toBe(15);
  });
});

describe('the log from tagged lines', () => {
  it('sorts each line into its kind and drops a kind the learner reads nothing from', () => {
    const l = learnerLog([
      { kind: 'raise', line: { t: T, n: 5 } },
      { kind: 'session', line: { t: T } },
      { kind: 'order', line: { t: T, courses: ['b'] } },
    ]);
    expect(l.raises).toEqual([{ t: T, n: 5 }]);
    expect(l).not.toHaveProperty('orders');
    expect(l.attempts).toEqual([]);
  });
});
