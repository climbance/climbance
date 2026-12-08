import type { AttemptRecord, Grade, Measure } from './types';

/** ISO-8601 UTC with seconds, as Python's datetime.now(UTC).isoformat(timespec="seconds"). */
export function isoNow(ms: number = Date.now()): string {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', '+00:00');
}

export function makeAttempt(
  t: string,
  course: string,
  id: string,
  ok: boolean,
  guess: boolean,
  grade?: Grade,
  card?: CardFields,
  measure?: Measure,
): AttemptRecord {
  const rec: AttemptRecord = { t, course, id, ok };
  if (guess) rec.guess = true;
  if (grade) rec.grade = grade;
  if (card?.missed) rec.missed = card.missed;
  if (card?.traps) rec.traps = card.traps;
  if (card?.wrong) rec.wrong = true;
  if (measure) rec.measure = measure;
  return rec;
}

export interface CardFields {
  grade: Grade;
  missed?: number[];
  traps?: number[];
  wrong?: true;
}

function gradeCard(points: number, recalled: Set<number>, traps: Set<number>, wrong: boolean): Grade {
  if (recalled.size === 0) return 'n';
  return recalled.size < points || traps.size > 0 || wrong ? 'p' : 'k';
}

/** The card part of an attempt record; empty lists and false are omitted. */
export function cardFields(points: number, recalled: Set<number>, traps: Set<number>, wrong: boolean): CardFields {
  const out: CardFields = { grade: gradeCard(points, recalled, traps, wrong) };
  const missed = Array.from({ length: points }, (_, i) => i).filter((i) => !recalled.has(i));
  if (missed.length) out.missed = missed;
  if (traps.size) out.traps = [...traps].sort((a, b) => a - b);
  if (wrong) out.wrong = true;
  return out;
}

/** "Knew 3/3", "Partly 3/3 · wrong claim", "Partly 2/3", "Didn't 0/3". */
export function cardLabel(points: number, recalled: Set<number>, traps: Set<number>, wrong: boolean): string {
  const word = { k: 'Knew', p: 'Partly', n: "Didn't" }[gradeCard(points, recalled, traps, wrong)];
  const extra = recalled.size && (traps.size || wrong) ? ' · wrong claim' : '';
  return `${word} ${recalled.size}/${points}${extra}`;
}
