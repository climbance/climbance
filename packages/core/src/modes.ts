import { type Board } from './schedule';
import { shuffle, type Rng } from './select';
import type { Question } from './types';

/** Exam pool: one module's unlocked core groups at the chosen level. */
export function examPool(b: Board, level: number): Question[] {
  if (b.courses.length !== 1) return [];
  const out: Question[] = [];
  for (const qs of b.servedGroups()) {
    if (qs[0].level !== level || !b.unlocked(qs[0])) continue;
    for (const q of qs) if (q.format !== 'card') out.push(q);
  }
  return out;
}

/** Uniform random sample of min(n, pool) questions, in sampled order. */
export function selectExam(b: Board, level: number, n: number, rng: Rng = Math.random): Question[] {
  return shuffle(examPool(b, level), rng).slice(0, n);
}
