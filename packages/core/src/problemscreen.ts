import type { components } from './api/schema';
import type { ProblemFrom } from './sitting';
import { techniqueLabel } from './words/pages';

// the strip under a problem's toolbar:
// `web-app/pages/problems/problem/screen.md`

type Studied = components['schemas']['Studied'];
type SubmissionRow = components['schemas']['SubmissionRow'];

export const OUTSIDE_A_CARD = 'Practice outside a card.';
export const TECHNIQUE_AFTER = 'The technique shows after you solve.';
export const REQUIRED_RUNGS = 'required rungs solved';

export interface ProblemContext {
  title: string;
  // the card the problem is a rung of, whose page the title opens
  card: string | null;
  // the problem's place on the card's ladder, where it is a rung
  rung: string | null;
  required: { solved: number; total: number; text: string } | null;
  note: string | null;
  attempt: string;
}

/** The current session's submissions, rows newest first: how many, and which solved first. */
export function sessionAttempts(rows: readonly SubmissionRow[]): { made: number; solvedOn: number | null } {
  const mine = rows.filter((one) => one.current).reverse();
  const first = mine.findIndex((one) => one.solved);
  return { made: mine.length, solvedOn: first === -1 ? null : first + 1 };
}

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

// "this session", since the meta under the title counts every attempt
export const attemptNote = (a: { made: number; solvedOn: number | null }) =>
  a.solvedOn !== null
    ? `Solved on the ${ordinal(a.solvedOn)} try this session`
    : `${ordinal(a.made + 1)} try this session`;

function fromTitle(from: Exclude<ProblemFrom, { kind: 'card' }>): string {
  if (from.kind === 'technique') return `From ${techniqueLabel(from.technique)}`;
  return from.kind === 'listing' ? 'From the problems' : 'From the overview';
}

/** Where the problem was opened from, and how far the card or the session has gone. */
export function problemContext(
  from: ProblemFrom,
  studied: Studied | null,
  problemId: string,
  attempts: { made: number; solvedOn: number | null },
): ProblemContext {
  const attempt = attemptNote(attempts);
  if (from.kind !== 'card') {
    // a technique pick already names the technique
    const note = from.kind === 'technique' ? OUTSIDE_A_CARD : `${OUTSIDE_A_CARD} ${TECHNIQUE_AFTER}`;
    return { title: fromTitle(from), card: null, rung: null, required: null, note, attempt };
  }
  const title = studied?.card.title ?? from.title ?? from.slug;
  const rungs = studied?.rungs ?? [];
  const at = rungs.findIndex((one) => one.problem.id === problemId);
  const required = rungs.filter((one) => one.required);
  const solved = required.filter((one) => one.solved).length;
  return {
    title,
    card: from.slug,
    rung: at === -1 ? null : `Rung ${at + 1} of ${rungs.length}`,
    required: required.length
      ? { solved, total: required.length, text: `${solved} of ${required.length} required solved` }
      : null,
    note: null,
    attempt,
  };
}
