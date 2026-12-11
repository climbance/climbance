import { describe, expect, it } from 'vitest';

import {
  cleared,
  listingFilter,
  listingParams,
  listingQuery,
  listingRow,
  listingView,
  NO_FILTER,
  pickQuery,
  searched,
  techniqueMenuLabel,
  techniqueProblemRows,
  toggled,
  type components,
} from './index';

const chip = (name: string, label = name) => ({ name, label, count: 1, total: 1, on: false });
const listing = {
  rows: [],
  difficulties: [],
  tags: [chip('sliding-window', 'Sliding window'), chip('hashing', 'Hashing')],
  statuses: [],
  shown: 0,
  pickable: 0,
  page: 1,
  pages: 1,
} as components['schemas']['Listing'];
const labels = new Map([
  ['sliding-window', 'Sliding window'],
  ['hashing', 'Hashing'],
]);
const listed = (attempts: number, solved: number) => ({
  problem_id: 'p1',
  slug: 'calm-stretch',
  title: 'Calm Stretch',
  difficulty: 'medium' as const,
  techniques: ['sliding-window', 'hashing'],
  attempt_count: attempts,
  solved_count: solved,
  last_attempt_at: null,
});

describe('the problem listing', () => {
  it('drills the one tag picked, and none where several are', () => {
    expect(listingView(listing, { ...NO_FILTER, techniques: ['dp'] }).drilled).toBe('dp');
    expect(listingView(listing, { ...NO_FILTER, techniques: ['dp', 'bfs'] }).drilled).toBeNull();
  });

  it('reads as filtered once any filter holds a pick, and not for the technique switch', () => {
    expect(listingView(listing, { ...NO_FILTER, every: true }).filtered).toBe(false);
    expect(listingView(listing, { ...NO_FILTER, statuses: ['solved'] }).filtered).toBe(true);
    expect(listingView(listing, { ...NO_FILTER, search: '  ' }).filtered).toBe(false);
    expect(listingView(listing, { ...NO_FILTER, search: 'crane' }).filtered).toBe(true);
  });

  it('asks the engine for the filters, the search and the page, and a pick for the filters alone', () => {
    const filter = { ...NO_FILTER, techniques: ['dp'], statuses: ['solved'], search: ' crane ', page: 2 };
    expect(listingQuery(filter)).toEqual({
      technique: ['dp'],
      difficulty: [],
      status: ['solved'],
      q: 'crane',
      page: 2,
    });
    expect(pickQuery(filter)).not.toHaveProperty('page');
  });

  it('returns to the first page when a filter is pressed or the search changes', () => {
    const filter = toggled({ ...NO_FILTER, page: 3 }, 'statuses', 'attempted');
    expect([filter.statuses, filter.page]).toEqual([['attempted'], 1]);
    expect(toggled(filter, 'statuses', 'attempted').statuses).toEqual([]);
    expect(searched({ ...NO_FILTER, page: 4 }, 'crane').page).toBe(1);
  });

  it('clears every filter and keeps the technique switch', () => {
    expect(cleared({ ...NO_FILTER, every: true, difficulties: ['hard'], page: 2 })).toEqual({ ...NO_FILTER, every: true });
  });

  it('carries the whole filter in the address and reads it back', () => {
    const filter = {
      techniques: ['heap'],
      difficulties: ['easy', 'hard'],
      statuses: ['solved'],
      search: 'crane',
      page: 3,
      every: true,
    };
    const params = listingParams(filter);
    expect(params.toString()).toBe('q=crane&difficulty=easy&difficulty=hard&technique=heap&status=solved&all=1&page=3');
    expect(listingFilter(params)).toEqual(filter);
    expect(listingParams(NO_FILTER).toString()).toBe('');
    expect(listingFilter(new URLSearchParams('page=x'))).toEqual(NO_FILTER);
  });
});

describe("a listing's row", () => {
  it('names a solved problem by its techniques, by display name', () => {
    expect(listingRow(listed(2, 1), false, labels)).toMatchObject({
      record: { kind: 'solved' },
      note: 'Sliding window · Hashing',
    });
  });

  it('hides the techniques of a problem not solved, unless every row shows them', () => {
    expect(listingRow(listed(3, 0), false, labels)).toMatchObject({ record: { kind: 'attempted', attempts: 3 }, note: null });
    expect(listingRow(listed(0, 0), false, labels)).toMatchObject({ record: null, note: null });
    expect(listingRow(listed(0, 0), true, labels).note).toBe('Sliding window · Hashing');
  });

  it('labels the technique menu by its one pick, or counts several', () => {
    expect(techniqueMenuLabel(listing, [])).toBe('Technique');
    expect(techniqueMenuLabel(listing, ['sliding-window'])).toBe('Sliding window');
    expect(techniqueMenuLabel(listing, ['sliding-window', 'hashing'])).toBe('2 techniques');
  });
});

describe("a technique's problems", () => {
  it('read as the listing reads them, the techniques shown once solved', () => {
    /** One problem reads as one row wherever it is listed. */
    const rows = techniqueProblemRows([
      { ...listed(2, 1), techniques: ['sliding-window', 'two-pointers'] },
      listed(3, 0),
    ]);
    expect(rows.map(({ record, note }) => ({ record, note }))).toEqual([
      { record: { kind: 'solved' }, note: 'Sliding window · Two pointers' },
      { record: { kind: 'attempted', attempts: 3 }, note: null },
    ]);
  });
});
