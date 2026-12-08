import { describe, expect, it } from 'vitest';

import { lessonNote, testEndNote, testOpen, testComeBack } from '../index';

describe('queue words', () => {
  it('drops the minutes of a lesson whose text is not held', () => {
    expect(lessonNote('Python', null, false)).toBe('Python');
    expect(lessonNote('Python', 7, true)).toBe('Python · ~7 min · read');
  });

  it('counts a test in the singular for one', () => {
    expect([testOpen(1), testOpen(60)]).toEqual(['1 question is open in this module.', '60 questions are open in this module.']);
    expect(testEndNote(1)).toBe('1 question is unanswered and counts as skipped.');
    expect(testEndNote(7)).toBe('7 questions are unanswered and count as skipped.');
  });

  it('says which misses come back in the reviews', () => {
    expect(testComeBack(4, 0)).toBe('The 4 you missed come back in your reviews.');
    expect(testComeBack(1, 0)).toBe('The one you missed comes back in your reviews.');
    expect(testComeBack(0, 3)).toBe("The 3 left unanswered don't come back in your reviews.");
    expect(testComeBack(0, 0)).toBe('');
  });
});
