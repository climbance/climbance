import type { Board } from './schedule';

/** The module's questions due for review now. */
export function dueCount(b: Board, now: number): number {
  return b.coreQuestions().filter((q) => b.toReview(q, now)).length;
}
