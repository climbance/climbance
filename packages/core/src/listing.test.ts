import { describe, expect, it } from 'vitest';

import { clearFilters, listingQuery, listingView, NO_FILTER, toggled, type components } from './index';

const listing = {
  rows: [],
  difficulties: [],
  tags: [],
  shown: 0,
  page: 1,
  pages: 1,
  progress: { total: 0, attempted: 0, solved: 0 },
} as components['schemas']['Listing'];

describe('the problem listing', () => {
  it('drills the one tag picked, and none where several are', () => {
    expect(listingView(listing, { ...NO_FILTER, techniques: ['dp'] }).drilled).toBe('dp');
    expect(listingView(listing, { ...NO_FILTER, techniques: ['dp', 'bfs'] }).drilled).toBeNull();
  });

  it('reads as filtered once either filter holds a pick', () => {
    expect(listingView(listing, NO_FILTER).filtered).toBe(false);
    expect(listingView(listing, { ...NO_FILTER, difficulties: ['hard'] }).filtered).toBe(true);
  });

  it('asks the engine for the filters and the page', () => {
    expect(listingQuery({ techniques: ['dp'], difficulties: ['hard'], page: 2 })).toEqual({
      technique: ['dp'],
      difficulty: ['hard'],
      page: 2,
    });
  });

  it('returns to the first page when a filter is pressed', () => {
    const filter = toggled({ ...NO_FILTER, page: 3 }, 'difficulties', 'easy');
    expect(filter).toEqual({ techniques: [], difficulties: ['easy'], page: 1 });
    expect(toggled(filter, 'difficulties', 'easy').difficulties).toEqual([]);
    expect(clearFilters(filter)).toBe('Clear the filter');
  });
});
