import { expect, it } from 'vitest';

import { labStart, labTitle, nextScenario, usedAgo, type ListedLab, type OfferedScenario } from './labstart';

const offered = (id: string, type: OfferedScenario['type'] = 'challenge'): OfferedScenario => ({
  id, type, title: id, description: '', goal: type === 'challenge' ? 'Reach it.' : null, requirements: [], has_cases: false, draft: false,
});
const OPEN = offered('open-lab', 'open_lab');
const SCENARIOS = [offered('first'), offered('second'), OPEN];
const lab = (id: string, scenario: OfferedScenario | null, finished = false): ListedLab => ({ id, created_at: '', used_at: '', finished, scenario });

it('suggests the first challenge to a user with no lab, and lists the others', () => {
  const start = labStart(SCENARIOS, []);
  expect(start.first).toEqual({ next: { scenario: SCENARIOS[0], lab: null, finished: false }, label: 'Start here' });
  expect(start.challenges.map(({ scenario }) => scenario.id)).toEqual(['second']);
  expect(start.open).toEqual([{ scenario: OPEN, lab: null, finished: false }]);
  expect(start.earlier).toEqual([]);
});

it('suggests the open lab where there is no challenge', () => {
  expect(labStart([OPEN], [])).toEqual({ first: { next: { scenario: OPEN, lab: null, finished: false }, label: 'Start here' }, challenges: [], open: [], earlier: [] });
});

it('opens on the lab last used, and gives each scenario its own latest lab', () => {
  const labs = [lab('l3', SCENARIOS[1]), lab('l2', OPEN), lab('l1', SCENARIOS[1])];
  const start = labStart(SCENARIOS, labs);
  expect(start.first).toEqual({ last: labs[0] });
  expect(start.challenges.map((row) => row.lab?.id ?? null)).toEqual([null, 'l3']);
  expect(start.open[0].lab?.id).toBe('l2');
  expect(start.earlier.map(({ id }) => id)).toEqual(['l2', 'l1']);
});

it('lists a lab whose scenario is gone, under a title of its own', () => {
  const start = labStart(SCENARIOS, [lab('l1', null)]);
  expect(start.first).toEqual({ last: lab('l1', null) });
  expect([labTitle(null), labTitle(SCENARIOS[0])]).toEqual(['Lab', 'first']);
});

it('says how long ago a lab was used, and the date past a day', () => {
  const now = Date.parse('2026-12-27T12:00:00Z');
  const said = (at: string) => usedAgo(at, now);
  expect(said('2026-12-27T11:59:30Z')).toBe('just now');
  expect(said('2026-12-27T12:00:30Z')).toBe('just now');
  expect(said('2026-12-27T11:59:00Z')).toBe('1 minute ago');
  expect(said('2026-12-27T09:00:00Z')).toBe('3 hours ago');
  expect(said('2026-12-25T10:05:00Z')).toMatch(/2026.*05/);
  expect(said('2026-12-25T10:05:00Z')).not.toBe(said('2026-12-25T10:15:00Z'));
});

it('leads past a finished lab, which stays among the earlier ones', () => {
  const done = lab('l1', SCENARIOS[0], true);
  const start = labStart(SCENARIOS, [done]);
  expect(start.first).toEqual({ next: { scenario: SCENARIOS[1], lab: null, finished: false }, label: 'Next challenge' });
  expect(start.challenges).toEqual([{ scenario: SCENARIOS[0], lab: done, finished: true }]);
  expect(start.earlier).toEqual([done]);

  const begun = lab('l2', SCENARIOS[1]);
  const on = labStart(SCENARIOS, [done, begun]);
  expect(on.first).toMatchObject({ next: { lab: begun } });
  expect(on.challenges.map(({ scenario }) => scenario.id)).toEqual(['first', 'second']);
  expect(on.earlier).toEqual([done]);
});

it('keeps a challenge finished once it was started again, and leads with the new lab', () => {
  const labs = [lab('l2', SCENARIOS[0]), lab('l1', SCENARIOS[0], true)];
  const start = labStart(SCENARIOS, labs);
  expect(start.first).toEqual({ last: labs[0] });
  expect(start.challenges[0]).toEqual({ scenario: SCENARIOS[0], lab: labs[0], finished: true });
});

it('goes on to the challenge after the finished one, then to a skipped one, then to the open lab', () => {
  const all = [offered('a'), offered('b'), offered('c'), OPEN];
  const after = (id: string | undefined, ...done: number[]) =>
    nextScenario(all, done.map((at) => lab(`l${at}`, all[at], true)), id).scenario.id;
  expect(after('b', 1)).toBe('c');
  expect(after('c', 1, 2)).toBe('a');
  expect(after('a', 0, 1, 2)).toBe('open-lab');
  // a retired challenge has no place in the order
  expect(after('gone')).toBe('a');
});
