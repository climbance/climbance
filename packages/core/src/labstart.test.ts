import { expect, it } from 'vitest';

import { labStart, labTitle, usedAgo, type ListedLab, type OfferedScenario } from './labstart';

const offered = (id: string, type: OfferedScenario['type'] = 'challenge'): OfferedScenario => ({
  id, type, title: id, description: '', goal: type === 'challenge' ? 'Reach it.' : null, requirements: [], has_cases: false, draft: false,
});
const OPEN = offered('open-lab', 'open_lab');
const SCENARIOS = [offered('first'), offered('second'), OPEN];
const lab = (id: string, scenario: OfferedScenario | null): ListedLab => ({ id, created_at: '', used_at: '', scenario });

it('suggests the first challenge to a user with no lab, and lists the others', () => {
  const start = labStart(SCENARIOS, []);
  expect(start.first).toEqual({ scenario: SCENARIOS[0] });
  expect(start.challenges.map(({ scenario }) => scenario.id)).toEqual(['second']);
  expect(start.open).toEqual([{ scenario: OPEN, lab: null }]);
  expect(start.earlier).toEqual([]);
});

it('suggests the open lab where there is no challenge', () => {
  expect(labStart([OPEN], [])).toEqual({ first: { scenario: OPEN }, challenges: [], open: [], earlier: [] });
});

it('opens on the lab last used, and gives each scenario its own latest lab', () => {
  const labs = [lab('l3', SCENARIOS[1]), lab('l2', OPEN), lab('l1', SCENARIOS[1])];
  const start = labStart(SCENARIOS, labs);
  expect(start.first).toEqual({ lab: labs[0] });
  expect(start.challenges.map((row) => row.lab?.id ?? null)).toEqual([null, 'l3']);
  expect(start.open[0].lab?.id).toBe('l2');
  expect(start.earlier.map(({ id }) => id)).toEqual(['l2', 'l1']);
});

it('lists a lab whose scenario is gone, under a title of its own', () => {
  const start = labStart(SCENARIOS, [lab('l1', null)]);
  expect(start.first).toEqual({ lab: lab('l1', null) });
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
