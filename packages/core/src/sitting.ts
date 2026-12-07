import type { components } from './api/schema';
import { failures, OUTCOME_LABELS, SEVEREST } from './recall';
import { BACK_BOARD, BACK_PROBLEMS } from './words/pages';

// a sitting, for every platform: `flows/drill-loop.md`, and `api/sitting.md`.
// Each platform keeps the draft in its own storage and times its own ticks.

type Timer = components['schemas']['Timer'];
type Carry = components['schemas']['Carry'];
type Submitted = components['schemas']['Submitted'];
type Outcome = components['schemas']['CaseOutcome'];

export interface TimerState {
  // no timer runs: the page shows no clock, and offers Start
  none: boolean;
  paused: boolean;
  running: boolean;
}

export function timerState(timer: Timer | null): TimerState {
  const none = timer === null || timer.stopped_at != null;
  const paused = !none && timer.pauses?.at(-1)?.until === null;
  return { none, paused, running: !none && !paused };
}

/**
 * The time to solve a stopped clock holds, where the solve the page shows
 * stopped the timer: `api/sitting.md`. Null where the clock shows nothing.
 */
export function solveClock(
  timer: Timer | null,
  made: Pick<Submitted, 'attempt'> | null,
): number | null {
  if (timer?.stopped_at == null || !made?.attempt.solved || made.attempt.timer_id !== timer.id) return null;
  return made.attempt.time_to_solve_sec ?? null;
}

/**
 * The seconds a clock shows: the engine's reading, counted on by the
 * platform's monotonic clock since the reading arrived, so a device clock set
 * wrong moves nothing.
 */
export function shownSeconds(elapsedSec: number | null, receivedAt: number, now: number, running: boolean): number {
  if (elapsedSec === null) return 0;
  return running ? elapsedSec + Math.max(0, now - receivedAt) / 1000 : elapsedSec;
}

export function duration(seconds: number): string {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

// the code a user typed on a problem and not yet submitted, kept per problem
// so the next sitting on it can find it. `at` is when it was typed, since a
// draft is carried by when it was written. `sitting` names a stored sitting it
// was typed in, an assisted one, so a reload there finds its own draft.
// `restored` says the user restored an earlier solve, which the attempts then
// report
export interface Draft {
  code: string;
  at: string;
  sitting: string | null;
  restored?: boolean;
}

export const draftKey = (problemId: string) => `climb:problem:${problemId}:draft`;

/**
 * A browser's key for one user's draft. A browser is shared between the
 * accounts signed in on it, and an unsent draft is that user's own code.
 */
export const userDraftKey = (user: string, problemId: string) => `climb:user:${user}:problem:${problemId}:draft`;

/** Every draft key a browser holds, any user's or none, which signing out deletes. */
export const isDraftKey = (key: string) => key.startsWith('climb:') && key.endsWith(':draft');

export function isDraft(value: unknown): value is Draft {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Draft).code === 'string' &&
    typeof (value as Draft).at === 'string' &&
    (typeof (value as Draft).sitting === 'string' || (value as Draft).sitting === null)
  );
}

/**
 * What the editor opens on: the newer of the draft and the last attempt's
 * code, where each is work in progress. While the solving sitting is open,
 * both are. Once it is over, a draft typed in it or before it is an answer and
 * is left where it is, as is a draft from before the card's run.
 */
export function opening(draft: Draft | null, carry: Carry | null): string | null {
  const closes = carry?.solved_closes_at ?? carry?.solved_at;
  const drafted =
    draft !== null &&
    (carry?.solving_open === true || !closes || Date.parse(draft.at) > Date.parse(closes)) &&
    (!carry?.run_started_at || Date.parse(draft.at) >= Date.parse(carry.run_started_at));
  const submitted = carry?.code != null && carry.at != null ? { code: carry.code, at: carry.at } : null;
  if (!drafted) return submitted?.code ?? null;
  if (submitted === null) return draft.code;
  return Date.parse(draft.at) >= Date.parse(submitted.at) ? draft.code : submitted.code;
}

/**
 * The code the editor opens on and whether it carries a restore: a stored
 * sitting finds what was typed in it, else its last submission, and practice
 * on the problem opens on the work in progress, else on the signature.
 */
export function editorOpening(
  kept: Draft | null,
  sittingId: string | null,
  carry: Carry | null,
  signature: string | null,
  last: Submitted | null = null,
): { code: string; restored: boolean } {
  const own = kept !== null && sittingId !== null && kept.sitting === sittingId;
  if (own) return { code: kept.code, restored: kept.restored === true };
  if (last?.attempt.code != null) return { code: last.attempt.code, restored: last.attempt.restored === true };
  return { code: opening(kept, carry) ?? (signature ? `${signature}\n    ` : ''), restored: false };
}

/** The outcome a run reads as: its severest case, so a verdict's line and its marks agree. */
export function severest(results: { outcome: Outcome }[]): Outcome | undefined {
  return SEVEREST.find((outcome) => results.some((one) => one.outcome === outcome));
}

export interface SubmissionView {
  solved: boolean;
  overall: Outcome | undefined;
  verdict: string;
  caseSummary: string;
  failures: string | null;
  // the first case failed, whole: the failing case is debugged by reading it
  failure: {
    title: string;
    outcome: Outcome;
    args: unknown[];
    expected: unknown;
    returned: unknown | null;
    // the Returned line as read: the value, or why a read-back has none
    returnedText: string | null;
    error: string | null;
  } | null;
}

// cut on screen past this many characters: a separating case weighs up to a
// mebibyte, and drawing it whole stalls the page. The response stays whole
export const VALUE_SHOWN = 2_000;

/** A failing case's value as the page draws it: cut unless the reader asked for it whole. */
export function cutValue(full: string, whole: boolean): { text: string; long: boolean } {
  const long = full.length > VALUE_SHOWN;
  return { text: long && !whole ? `${full.slice(0, VALUE_SHOWN)}…` : full, long };
}

export function submissionView(submitted: Submitted): SubmissionView {
  const results = submitted.verification.results ?? [];
  const passed = results.filter((one) => one.outcome === 'passed').length;
  const failed = failures(results);
  const failure = submitted.failure;
  const index = failure ? results.findIndex((one) => one.case_id === failure.case_id) : -1;
  const caseSummary = `${passed} of ${results.length} cases passed`;
  return {
    caseSummary,
    solved: submitted.attempt.solved,
    overall: severest(results),
    verdict: `${submitted.attempt.solved ? 'Solved' : 'Not solved'}: ${caseSummary}`,
    failures: failed.length ? failed.join(' · ') : null,
    failure: failure && {
      title: `Case ${index + 1}: ${OUTCOME_LABELS[failure.outcome]}`,
      outcome: failure.outcome,
      args: failure.args,
      expected: failure.expected,
      // a returned value reads only where the case returned the wrong one
      returned: failure.outcome === 'wrong' ? failure.returned : null,
      returnedText:
        failure.outcome !== 'wrong'
          ? null
          : failure.returned_kept === false
            ? RETURNED_NOT_KEPT
            : JSON.stringify(failure.returned),
      error: failure.error,
    },
  };
}

/** The page a problem was opened from: the way back from it returns there, `web-app/README.md`, The structure. */
export type ProblemFrom =
  | { kind: 'card'; slug: string; title: string | null }
  // `query` is the listing's own, so the way back returns to the same list
  | { kind: 'listing'; query: string }
  | { kind: 'technique'; technique: string }
  | { kind: 'board' };

// a card names the page before a listing filtered to one tag does, and that
// tag is a technique the pick did not come from
export function problemFrom(
  card: { slug: string; title: string | null } | null,
  technique: string | null,
  listing: string | null,
): ProblemFrom {
  if (card !== null) return { kind: 'card', ...card };
  if (listing !== null) return { kind: 'listing', query: listing };
  if (technique !== null) return { kind: 'technique', technique };
  return { kind: 'board' };
}

/** The page's header link back, named as the page it returns to. */
export function backLabel(from: ProblemFrom): string {
  switch (from.kind) {
    case 'card':
      return from.title ?? from.slug;
    case 'listing':
      return BACK_PROBLEMS;
    case 'technique':
      return from.technique;
    case 'board':
      return BACK_BOARD;
  }
}

// the sitting's words, each said on every platform
export function sittingBack(from: ProblemFrom): string {
  switch (from.kind) {
    case 'card':
      return 'Back to the card';
    case 'listing':
      return 'Back to the problems';
    case 'technique':
      return `Back to ${from.technique}`;
    case 'board':
      return 'Back to the board';
  }
}
export const CLOCK_RUNNING = 'The timer is running';
export const CLOCK_PAUSED = 'paused';
export const CLOCK_IS_PAUSED = 'The timer is paused';
export const CLOCK_SOLVED = 'The timer stopped at the solve';
export const SITTING_ENDED = 'This session has ended';
export const CLOCK_START = 'Start';
export const CLOCK_RESUME = 'Resume';
export const CLOCK_PAUSE = 'Pause';
export const CLOCK_STOP = 'Stop';
// a cold sitting's own press: `api/sitting.md`, The stored sitting
export const SITTING_END = 'End';
export const timerLabel = (press: string) => `${press} timer`;
// after a solve the press reads as a repeat, so the next step stays the solve's.
// A busy press keeps its label: `web-app/design-system.md`
export const submitLabel = (again = false) => (again ? 'Submit again' : 'Submit');
/** The note beside the presses while a submission runs, naming the cases where known. */
export const submittingNote = (cases: number | null) =>
  cases ? `Submitting… running all ${cases === 1 ? '1 case' : `${cases} cases`}` : 'Submitting…';
// the shortcut inside the press, in the platform's own key names
export const submitShortcut = (mac: boolean) => (mac ? '⌘↵' : 'Ctrl ↵');
export const RESULTS = 'Results';
// before the first run: what each press does, and that Run records no attempt
export const RESULTS_EMPTY =
  'Run tries your code on the cases in Cases and records no attempt. Submit runs every case and records the attempt.';
export const RESTORE_SOLVE = 'Restore my last solve';
export const sittingRefused = (why: string) => `Refused: ${why}`;
export const CLAIM_TITLE = 'The claim';
// a first-time user meets the claim with nothing else saying what it is for
export const CLAIM_NOTE =
  'Your answer decides which techniques this attempt counts toward on your board. Each attempt of the session is asked in turn.';
export const FAILURE_ARGS = 'Arguments';
export const FAILURE_EXPECTED = 'Expected';
export const FAILURE_RETURNED = 'Returned';
export const RETURNED_NOT_KEPT = 'not kept for this submission';
export const FAILURE_ERROR = 'Error';
