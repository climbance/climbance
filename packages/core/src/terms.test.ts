import { describe, expect, it } from 'vitest';

import { termsOfUse } from './index';

describe('the terms of use', () => {
  it('holds the text the page renders, dated', () => {
    expect(termsOfUse().title).toBe('Terms of use');
    expect(termsOfUse().updated).not.toBeNull();
  });
});
