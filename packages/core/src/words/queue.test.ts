import { describe, expect, it } from 'vitest';

import { askSubmit, examReviewNext, lessonNote } from '../index';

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
    expect(lessonNote('Python', null, false)).toBe('Python');
    expect(lessonNote('Python', 7, true)).toBe('Python · ~7 min · read');
  });
});
