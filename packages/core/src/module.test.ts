import { describe, expect, it } from 'vitest';

import {
  Board,
  dueCount,
  focusLabel,
  focusLine,
  loadSnapshot,
  startPreview,
} from './index';

const mk = (id: string, sub: string, level: number) => ({
  id,
  topic: 't',
  sub,
  level,
  kind: 'concept',
  prompt: id,
  format: 'choice' as const,
  choices: ['a', 'b', 'c'],
  answer: ['A'],
});
const catalog = loadSnapshot({
  format: 6,
  courses: [
    {
      slug: 'c',
      definition: {
        title: 'C',
        pass_ratio: 1,
        kinds: ['concept'],
        topic: [{ slug: 't', optional: false, title: 'Types', subs: ['s1', 's2'], sub_titles: { s1: 'Ints' } }],
      },
      questions: [mk('a', 's1', 0), mk('b', 's1', 0), mk('c', 's1', 1), mk('d', 's2', 0)],
    },
  ],
} as never);
const T = '2026-11-10T08:00:00.000Z';
const NOW = Date.parse('2026-11-10T12:00:00.000Z');
describe('the due count', () => {
  it('counts a question answered wrong once its step has passed, and none unseen', () => {
    const b = Board.build(catalog, [{ t: T, course: 'c', id: 'd', ok: false }]);
    expect(dueCount(b, NOW)).toBe(1);
    expect(dueCount(Board.build(catalog, []), NOW)).toBe(0);
  });
});

describe('the start sheet', () => {
  it('counts what its choices leave, and names the press', () => {
    const b = Board.build(catalog, []);
    expect(startPreview(b, { course: 'c', topic: 't', sub: 's1', level: 0 }, 10, NOW)).toMatchObject({
      reviews: 0,
      newLeft: 10,
      empty: false,
      label: 'Start · 0 reviews · 10 new',
    });
  });

  it('says so where nothing is ready', () => {
    const b = Board.build(catalog, []);
    expect(startPreview(b, { course: 'c', due: true }, 10, NOW).label).toBe('Nothing ready here');
  });
});

describe('the focus label', () => {
  it('names the topic and the subtopic by their titles', () => {
    expect(focusLabel({ course: 'c', topic: 't', sub: 's1' }, catalog)).toBe('C › Types › Ints');
  });
});

describe('the focus record', () => {
  it('clears the focus where none is given', () => {
    expect(focusLine(null)).toEqual({ course: null, topic: null, sub: null, strict: false });
  });

  it('names a certification only on a certification focus', () => {
    expect(focusLine({ course: 'c', topic: 't', sub: null, strict: true, cert: 'c-t-associate' })).toEqual({
      course: 'c',
      topic: 't',
      sub: null,
      strict: true,
      cert: 'c-t-associate',
    });
  });
});
