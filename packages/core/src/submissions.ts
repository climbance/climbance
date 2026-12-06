import type { components } from './api/schema';
import { lastAt } from './account';
import { OUTCOME_LABELS } from './recall';
import { duration, RETURNED_NOT_KEPT } from './sitting';
import { ARGUMENTS } from './testrun';

// a problem's submissions read back, for every platform: the list and one
// submission whole, `api/submission.md`, Reading submissions back

type Row = components['schemas']['SubmissionRow'];
type Read = components['schemas']['SubmissionRead'];
type Outcome = components['schemas']['CaseOutcome'];

export const PROBLEM_TAB = 'Problem';
export const SUBMISSIONS = 'Submissions';
export const ALL_SUBMISSIONS = 'All submissions';
export const NO_SUBMISSIONS = 'No submissions yet. Submit runs every case and records the attempt.';
export const USE_AS_TESTCASE = 'Use as testcase';
export const REVIEW_SUBMISSION = 'Review';
export const REVIEWED = 'Reviewed';
export const REVIEW_SUBMISSION_NOTE = 'Choose which techniques this submission counts toward on your board.';
export const CODE_HEADING = 'Code';
export const CODE_SAME = 'same as the editor';
export const CODE_DIFFERS = 'differs from the editor';
export const closeSubmission = (title: string) => `Close ${title}`;
export const TESTCASES_FULL = 'The Testcase tab holds eight cases already.';

/** The verdict a submission is named by: Solved, or its first failing case's outcome. */
export function verdictTitle(solved: boolean, outcome: Outcome | null): string {
  if (solved) return 'Solved';
  const label = outcome ? OUTCOME_LABELS[outcome] : 'not solved';
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const cases = (passed: number, total: number) => `${passed} / ${total} cases passed`;

// what sets a submission apart from a plain one
function marks(row: { current: boolean; timed: boolean; cold: boolean; assistance: string | null }) {
  return [
    ...(row.current ? ['this session'] : []),
    ...(row.timed ? ['timed'] : []),
    ...(row.cold ? ['cold'] : []),
    ...(row.assistance ? [row.assistance] : []),
  ];
}

export interface SubmissionRowView {
  id: string;
  title: string;
  // the colour key: passed on a solve
  outcome: Outcome;
  cases: string;
  when: string;
  time: string | null;
  marks: string[];
  reviewed: boolean;
}

export function submissionRows(rows: Row[], now: number): SubmissionRowView[] {
  return rows.map((row) => ({
    id: row.attempt_id,
    title: verdictTitle(row.solved, row.outcome),
    outcome: row.solved ? 'passed' : (row.outcome ?? 'wrong'),
    cases: cases(row.passed, row.cases),
    when: `${lastAt(row.finished_at, now)}, ${new Date(row.finished_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    time: row.time_to_solve_sec === null ? null : duration(row.time_to_solve_sec),
    marks: marks(row),
    reviewed: row.reviewed,
  }));
}

export interface SubmissionReadView {
  // a solve names its time to solve where the timer ran
  title: string;
  outcome: Outcome;
  cases: string;
  submitted: string;
  marks: string[];
  failure: {
    title: string;
    outcome: Outcome;
    // each argument under its parameter's name, or the whole list under one
    inputs: { name: string; text: string }[];
    args: unknown[];
    returnedText: string | null;
    expectedText: string;
    error: string | null;
  } | null;
  code: string;
}

export function submissionRead(read: Read, names: string[] | null): SubmissionReadView {
  const results = read.verification?.results ?? [];
  const passed = results.filter((one) => one.outcome === 'passed').length;
  const failure = read.failure;
  const index = failure ? results.findIndex((one) => one.case_id === failure.case_id) : -1;
  const title = verdictTitle(read.attempt.solved, failure?.outcome ?? null);
  const time = read.attempt.time_to_solve_sec;
  // the strip above names the session, so the detail leaves the mark out
  const row = {
    current: false,
    timed: read.attempt.timer_id != null,
    cold: read.cold,
    assistance: read.attempt.assistance ?? null,
  };
  return {
    title: read.attempt.solved && time != null ? `Solved in ${duration(time)}` : title,
    outcome: read.attempt.solved ? 'passed' : (failure?.outcome ?? 'wrong'),
    cases: `${passed} of ${results.length} cases passed`,
    submitted: `Submitted ${new Date(read.attempt.finished_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`,
    marks: marks(row),
    failure: failure && {
      title: `Case ${index + 1}: ${OUTCOME_LABELS[failure.outcome]}`,
      outcome: failure.outcome,
      inputs:
        names && names.length === failure.args.length
          ? failure.args.map((one, at) => ({ name: names[at], text: JSON.stringify(one) }))
          : [{ name: ARGUMENTS, text: JSON.stringify(failure.args) }],
      args: failure.args,
      // a returned value reads only where the case returned the wrong one
      returnedText:
        failure.outcome !== 'wrong'
          ? null
          : failure.returned_kept === false
            ? RETURNED_NOT_KEPT
            : JSON.stringify(failure.returned),
      expectedText: JSON.stringify(failure.expected),
      error: failure.error ?? null,
    },
    code: read.attempt.code ?? '',
  };
}

/**
 * The submission's code against the editor's: the row opens by itself where
 * the two differ, or for a submission older than the latest.
 */
export function codeAgainstEditor(code: string, editor: string, latest: boolean): { open: boolean; note: string } {
  const same = code.trimEnd() === editor.trimEnd();
  return { open: !same || !latest, note: same ? CODE_SAME : CODE_DIFFERS };
}
