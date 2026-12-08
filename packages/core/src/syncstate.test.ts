import { describe, expect, it } from 'vitest';

import { syncErrorSummary } from './syncstate';

describe('syncErrorSummary', () => {
  it('recognises being offline', () => {
    expect(syncErrorSummary('the request timed out')).toBe('Offline · retrying automatically');
  });
  it('falls back to a generic line', () => {
    expect(syncErrorSummary('something else')).toBe('Sync failed · retrying automatically');
  });
});
