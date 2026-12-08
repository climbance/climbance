import { describe, expect, it } from 'vitest';

import { lessonNote, testEndNote, testOpen, testComeBack, testTopicScore } from '../index';

describe('queue words', () => {
  it('drops the minutes of a lesson whose text is not held', () => {
    expect(lessonNote('Python', null, false)).toBe('Python');
    expect(lessonNote('Python', 7, true)).toBe('Python · ~7 min · read');
  });

  it("reads a topic's share in words, not as a fraction", () => {
    expect(testTopicScore(2, 8)).toBe('2 of 8');
  });

  it('counts a test in the singular for one', () => {
    expect([testOpen(1), testOpen(60)]).toEqual(['1 question is open in this module.', '60 questions are open in this module.']);
    expect(testEndNote(1)).toBe("1 question is unanswered. It counts against the score and doesn't come back in your reviews.");
    expect(testEndNote(12)).toBe(
      "12 questions are unanswered. They count against the score and don't come back in your reviews.",
    );
  });

  it("says which misses come back in the reviews, in the results' own counts", () => {
    expect(testComeBack(4, 0, 0)).toBe('The 4 wrong questions come back in your reviews.');
    expect(testComeBack(1, 0, 0)).toBe('The 1 wrong question comes back in your reviews.');
    expect(testComeBack(2, 1, 0)).toBe('The 2 wrong and 1 skipped questions come back in your reviews.');
    expect(testComeBack(1, 1, 3)).toBe(
      "The 1 wrong and 1 skipped questions come back in your reviews. The 3 unanswered questions don't.",
    );
    expect(testComeBack(0, 0, 3)).toBe("The 3 unanswered questions don't come back in your reviews.");
    expect(testComeBack(0, 0, 0)).toBe('');
  });
});
