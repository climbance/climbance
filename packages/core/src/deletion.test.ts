import { describe, expect, it } from 'vitest';

import { accountDeletion } from './index';

describe('the account deletion page', () => {
  it('holds the text the Play listing links, dated', () => {
    expect(accountDeletion().title).toBe('Deleting your account');
    expect(accountDeletion().updated).not.toBeNull();
  });

  it('names the settings labels a user presses', async () => {
    const { DELETE_ACCOUNT, DELETE_OPEN, SETTINGS, YOUR_DATA, EXPORT } = await import('./index');
    for (const label of [DELETE_ACCOUNT, DELETE_OPEN, SETTINGS, YOUR_DATA, EXPORT]) {
      expect(accountDeletion().body).toContain(`**${label}**`);
    }
  });
});
