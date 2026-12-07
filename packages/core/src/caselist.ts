import type { components } from './api/schema';

// one list of a run's cases, for a problem's results and a recall's details
// alike: `web-app/pages/problems/problem/screen.md`

type Outcome = components['schemas']['CaseOutcome'];

export const NOT_CHECKED = 'not checked';

export interface CaseLine {
  label: string;
  // null where the reference gave no answer to compare with
  outcome: Outcome | null;
  // the outcome in words, so colour is never the only signal
  word: string;
  // the row's one line while it is folded
  brief: string;
  args: string | null;
  expected: string | null;
  returned: string | null;
  error: string | null;
  note: string | null;
}

const WORDS = {
  passed: ['passed', 'passed'],
  wrong: ['wrong answer', 'wrong answers'],
  timeout: ['timed out', 'timed out'],
  crashed: ['crashed', 'crashed'],
} as const;

const FAILURES = ['wrong', 'timeout', 'crashed'] as const;

export const outcomeWord = (outcome: Outcome | null) => (outcome ? WORDS[outcome][0] : NOT_CHECKED);

export const passedLine = (outcomes: readonly (Outcome | null)[]) =>
  `${outcomes.filter((one) => one === 'passed').length} of ${outcomes.length} passed`;

/** A run's outcomes in one line: the passes, each failure in a fixed order, then the cases not checked. */
export function runSummary(outcomes: readonly (Outcome | null)[]): string {
  const count = (outcome: Outcome | null) => outcomes.filter((one) => one === outcome).length;
  const failed = FAILURES.filter((one) => count(one) > 0).map(
    (one) => `${count(one)} ${WORDS[one][count(one) === 1 ? 0 : 1]}`,
  );
  const unchecked = count(null) ? [`${count(null)} ${NOT_CHECKED}`] : [];
  return [passedLine(outcomes), ...failed, ...unchecked].join(' · ');
}

/** The arguments in one line, each under its parameter's name where the names are known. */
export function argumentsLine(args: readonly unknown[], names: readonly string[] | null): string {
  return names && names.length === args.length
    ? args.map((one, at) => `${names[at]} = ${JSON.stringify(one)}`).join(', ')
    : args.map((one) => JSON.stringify(one)).join(', ');
}

// the server stores a returned value as Python's JSON text, spaced after each
// comma; re-encoded, it reads in the same form as the expected value beside it
export function jsonText(stored: string): string {
  try {
    return JSON.stringify(JSON.parse(stored));
  } catch {
    // Python's NaN and Infinity are not JSON
    return stored;
  }
}

/** The folded row's line: the time of a pass, the error's last line, or the two values. */
export function briefOf(line: Omit<CaseLine, 'brief' | 'label' | 'word'>, elapsedMs: number | null): string {
  if (line.outcome === 'passed') return elapsedMs == null ? '' : `${elapsedMs} ms`;
  // a traceback ends on the exception and its message
  if (line.error) return line.error.trim().split('\n').at(-1) ?? '';
  if (line.expected !== null && line.returned !== null) return `expected ${line.expected}, returned ${line.returned}`;
  return '';
}

// failures before passes, so the first one is what the list opens on
const RANK: (Outcome | null)[] = [...FAILURES, null, 'passed'];

export function failuresFirst(lines: readonly CaseLine[]): CaseLine[] {
  // a stable sort keeps the cases' own order within one outcome
  return [...lines].sort((a, b) => RANK.indexOf(a.outcome) - RANK.indexOf(b.outcome));
}
