import { describe, expect, it } from 'vitest';

import type { Course } from '../types';
import { startTitle } from './module';

describe('module words', () => {
  it('titles a study session by its narrowest scope', () => {
    const c = {
      title: 'Python',
      topics: [{ slug: 'core', title: 'Core', subs: ['loops'], subTitles: { loops: 'Loops' } }],
    } as unknown as Course;
    expect(startTitle(c, { topic: null, sub: null })).toBe('Python');
    expect(startTitle(c, { topic: 'core', sub: null })).toBe('Core');
    expect(startTitle(c, { topic: 'core', sub: 'loops' })).toBe('Loops');
  });
});
