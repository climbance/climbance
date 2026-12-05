import { describe, expect, it } from 'vitest';

import type { Course } from '../types';
import { moduleMeta, moduleSummary, startTitle } from './module';

describe('module words', () => {
  it('counts topics in the singular for one', () => {
    expect(moduleMeta(1, 3, false)).toBe('1 topic · 3 due · active');
    expect(moduleMeta(2, 0, true)).toBe('2 topics · 0 due · paused');
  });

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

describe("a module's summary", () => {
  it('names the retained, the weak and the due in a week', () => {
    expect(moduleSummary({ retained: 3, weak: 1, soon: 4 })).toBe('3 retained · 1 weak · 4 more due within 7 days');
  });
});
