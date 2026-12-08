import { describe, expect, it } from 'vitest';

import {
  confirmsDeletion,
  deleteAccount,
  engineClient,
  exportedRecord,
  lastAt,
  type EngineClient,
  unanswered,
} from './index';

const NOW = Date.parse('2026-11-10T12:00:00Z');

describe('how long ago a day was', () => {
  it('reads a day never reached as never', () => {
    expect(lastAt(null, NOW)).toBe('never');
    expect(lastAt('2026-11-10T08:00:00Z', NOW)).toBe('today');
    expect(lastAt('2026-11-09T11:00:00Z', NOW)).toBe('yesterday');
    expect(lastAt('2026-11-03T08:00:00Z', NOW)).toBe('7 days ago');
    expect(lastAt('2026-10-05T12:00:00Z', NOW)).toBe('a month ago');
    expect(lastAt('2026-09-05T12:00:00Z', NOW)).toBe('2 months ago');
  });
});

describe('deleting the account', () => {
  const me = { email: 'solver@example.com', user_id: 'u-4f9c2a' };

  it('is confirmed by the name the account menu shows, typed back', () => {
    expect(confirmsDeletion(' solver@example.com ', me)).toBe(true);
    expect(confirmsDeletion('u-4f9c2a', me)).toBe(false);
    expect(confirmsDeletion('u-4f9c2a', { email: null, user_id: 'u-4f9c2a' })).toBe(true);
    expect(confirmsDeletion('', undefined)).toBe(false);
  });

  it('names a refused deletion rather than reading it as deleted', async () => {
    const client = { DELETE: () => Promise.resolve({ error: { detail: 'no' } }) } as unknown as EngineClient;
    expect(await deleteAccount(client, 'x')).toEqual({ ok: false, refused: expect.any(String) });
  });

  it("reads a proxy's empty 502 as refused, not as deleted", async () => {
    const fetch = async () => new Response(null, { status: 502, headers: { 'Content-Length': '0' } });
    const client = engineClient('https://engine.test', { fetch });
    expect(await deleteAccount(client, 'x')).toEqual({ ok: false, refused: unanswered(502) });
  });
});

describe('exporting the record', () => {
  it('reads the record as the text a file holds', async () => {
    const client = { GET: () => Promise.resolve({ data: { user_id: 'u-4f9c2a' } }) } as unknown as EngineClient;
    const exported = await exportedRecord(client);
    expect(exported.ok && JSON.parse(exported.value)).toEqual({ user_id: 'u-4f9c2a' });
  });
});
