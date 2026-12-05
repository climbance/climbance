import { describe, expect, it } from 'vitest';

import {
  askSubmit,
  examModuleChoice,
  examReviewNext,
  lessonNote,
  lessonStats,
  certExamRule,
} from '../index';

describe('queue words', () => {
  it('names the answer press by whether an exam runs and ends', () => {
    expect([askSubmit(false, true), askSubmit(true, false), askSubmit(true, true)]).toEqual([
      'Submit',
      'Next',
      'Submit and finish',
    ]);
  });

  it('names the review action on the last missed question', () => {
    expect([examReviewNext(false), examReviewNext(true)]).toEqual(['Next missed', 'Back to results']);
  });

  it('drops the minutes of a lesson whose text is not held', () => {
    expect(lessonStats('Read', 0)).toEqual([{ value: 'Read', label: '' }]);
    expect(lessonStats('Read', 7)[1]).toEqual({ value: '~7 min', label: '' });
    expect(lessonNote('Python', null, false)).toBe('Python');
    expect(lessonNote('Python', 7, true)).toBe('Python · ~7 min · read');
  });
});

describe("an exam's module choice", () => {
  it('marks a paused module', () => {
    expect(examModuleChoice({ title: 'Python', paused: true })).toBe('Python (paused)');
    expect(examModuleChoice({ title: 'Python' })).toBe('Python');
  });
});

describe("a certification exam's rule", () => {
  it('names the size and the pass mark before the start', () => {
    expect(certExamRule(20, 0.8)).toBe(
      '20 questions, pass 80%. Stopping before the last question stores the exam as not passed.',
    );
  });
});
