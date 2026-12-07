import { describe, expect, it } from 'vitest';

import {
  submitLabel,
  submittingNote,
  runningNote,
  submitShortcut,
  backLabel,
  caseLabel,
  cutValue,
  draftKey,
  isDraftKey,
  userDraftKey,
  duration,
  editorOpening,
  RETURNED_NOT_KEPT,
  opening,
  problemFrom,
  shownSeconds,
  solveClock,
  sittingBack,
  timerState,
  submissionView,
  VALUE_SHOWN,
  type components,
  type Draft,
} from './index';

type Timer = components['schemas']['Timer'];
type Carry = components['schemas']['Carry'];
type Submitted = components['schemas']['Submitted'];

const timer = (over: Partial<Timer> = {}): Timer =>
  ({ id: 't1', started_at: '2026-11-11T10:00:00Z', stopped_at: null, pauses: [], ...over }) as Timer;
const carry = (over: Partial<Carry> = {}): Carry => ({
  code: null,
  at: null,
  solved_at: null,
  solving_open: false,
  solved_closes_at: null,
  solved_code: null,
  run_started_at: null,
  ...over,
});
const draft = (code: string, at: string, sittingId: string | null = 'old'): Draft => ({ code, at, sitting: sittingId });

describe('the timer', () => {
  it('reads none, running and paused, a stopped timer as none', () => {
    expect(timerState(null)).toEqual({ none: true, paused: false, running: false });
    expect(timerState(timer())).toEqual({ none: false, paused: false, running: true });
    const paused = timer({ pauses: [{ at: '2026-11-11T10:05:00Z', until: null }] });
    expect(timerState(paused)).toMatchObject({ paused: true, running: false });
    expect(timerState(timer({ stopped_at: '2026-11-11T10:30:00Z' })).none).toBe(true);
  });

  it('counts on from the engine reading while running, and holds it otherwise', () => {
    expect(shownSeconds(60, 1000, 3500, true)).toBe(62.5);
    expect(shownSeconds(60, 1000, 3500, false)).toBe(60);
    expect(shownSeconds(null, 1000, 3500, true)).toBe(0);
    expect(duration(3725)).toBe('1:02:05');
    expect(duration(65.9)).toBe('1:05');
  });
});

describe("a draft's key", () => {
  it("names the user, so one account never opens another's code", () => {
    expect(userDraftKey('u-4f9c2a', 'p1')).not.toBe(userDraftKey('u-7b1e3d', 'p1'));
  });

  it("finds every draft a browser holds, a user's or one written before the user was named", () => {
    expect(isDraftKey(userDraftKey('u-4f9c2a', 'p1'))).toBe(true);
    expect(isDraftKey(draftKey('p1'))).toBe(true);
    expect(isDraftKey('climb:clock')).toBe(false);
  });
});

describe('the code a sitting opens on', () => {
  it('opens on the newer of the draft and the last attempt', () => {
    const attempt = carry({ code: 'submitted', at: '2026-11-11T10:00:00Z' });
    expect(opening(draft('typed', '2026-11-11T11:00:00Z'), attempt)).toBe('typed');
    expect(opening(draft('typed', '2026-11-11T09:00:00Z'), attempt)).toBe('submitted');
  });

  it('carries no draft from the solving sitting once it is over, nor from before the run', () => {
    const solved = carry({ solved_at: '2026-11-11T10:00:00Z', solved_closes_at: '2026-11-11T10:45:00Z' });
    expect(opening(draft('answer', '2026-11-11T10:30:00Z', null), solved)).toBeNull();
    expect(opening(draft('early', '2026-11-11T09:00:00Z', null), solved)).toBeNull();
    expect(opening(draft('new', '2026-11-11T12:00:00Z', null), solved)).toBe('new');
    const run = carry({ run_started_at: '2026-11-11T10:00:00Z' });
    expect(opening(draft('before', '2026-11-11T09:00:00Z'), run)).toBeNull();
  });

  it('carries the draft while the solving sitting is open', () => {
    const open = carry({ solved_at: '2026-11-11T10:00:00Z', solving_open: true });
    expect(opening(draft('tidied', '2026-11-11T10:05:00Z', null), open)).toBe('tidied');
  });

  it("finds the sitting's own draft on a reload, else opens on the signature", () => {
    const own = { ...draft('mine', '2026-11-11T09:00:00Z', 's1'), restored: true };
    expect(editorOpening(own, 's1', null, 'def solve(a):')).toEqual({ code: 'mine', restored: true });
    expect(editorOpening(null, null, null, 'def solve(a):')).toEqual({ code: 'def solve(a):\n    ', restored: false });
  });

  it('opens a sitting with no draft of its own on its last submission', () => {
    const last = { attempt: { code: 'sent', restored: false } } as unknown as Submitted;
    expect(editorOpening(null, 's1', null, 'def solve(a):', last)).toEqual({ code: 'sent', restored: false });
    const own = { sitting: 's1', code: 'mine', at: '2026-11-16T00:00:00Z', restored: false };
    expect(editorOpening(own, 's1', null, 'def solve(a):', last).code).toBe('mine');
  });
});

describe('a submission read back', () => {
  it('reads the verdict, the failure mix and the first failing case whole', () => {
    const view = submissionView({
      attempt: { solved: false },
      verification: {
        results: [
          { case_id: 'a', outcome: 'passed' },
          { case_id: 'b', outcome: 'wrong' },
          { case_id: 'c', outcome: 'timeout' },
        ],
      },
      failure: { case_id: 'b', outcome: 'wrong', args: [1], expected: 2, returned: 3, error: null },
    } as unknown as Submitted);
    expect(view.verdict).toBe('Not solved: 1 of 3 cases passed');
    expect(view.overall).toBe('wrong');
    expect(view.failures).toBe('1 wrong answer · 1 timed out');
    expect(view.failure).toMatchObject({ title: 'Case 2: wrong answer', returned: 3, returnedText: '3' });
  });

  it('says a read-back kept no returned value, where a run before the bound or past it kept none', () => {
    const view = submissionView({
      attempt: { solved: false },
      verification: { results: [{ case_id: 'b', outcome: 'wrong' }] },
      failure: {
        case_id: 'b',
        outcome: 'wrong',
        args: [1],
        expected: 2,
        returned: null,
        returned_kept: false,
        error: null,
      },
    } as unknown as Submitted);
    expect(view.failure?.returnedText).toBe(RETURNED_NOT_KEPT);
  });

  it('cuts a long value unless asked for it whole, and keeps a short one', () => {
    const long = 'x'.repeat(VALUE_SHOWN + 1);
    expect(cutValue(long, false)).toEqual({ text: `${'x'.repeat(VALUE_SHOWN)}…`, long: true });
    expect(cutValue(long, true).text).toBe(long);
    expect(cutValue('[1]', false)).toEqual({ text: '[1]', long: false });
  });

  it("names a case's mark by its outcome, and its time where one was measured", () => {
    expect(caseLabel(0, 'passed', 12)).toBe('case 1: passed, 12 ms');
    expect(caseLabel(1, 'crashed', null)).toBe('case 2: crashed');
  });
});

describe('the way back from a problem', () => {
  it('names the page the problem came from, a card first', () => {
    const card = { slug: 'two-pointers', title: 'Two pointers' };
    expect(problemFrom(card, 'two-pointers', null)).toEqual({ kind: 'card', ...card });
    expect(problemFrom(null, 'heap', 'status=solved')).toEqual({ kind: 'listing', query: 'status=solved' });
    expect(problemFrom(null, 'heap', null)).toEqual({ kind: 'technique', technique: 'heap' });
    expect(problemFrom(null, null, null)).toEqual({ kind: 'board' });
  });

  it('labels the header link and the sitting press by that page', () => {
    const from = problemFrom(null, 'heap', null);
    expect(backLabel(from)).toBe('heap');
    expect(sittingBack(from)).toBe('Back to heap');
    expect(sittingBack(problemFrom(null, null, ''))).toBe('Back to the problems');
    expect(backLabel(problemFrom({ slug: 'dp', title: null }, null, null))).toBe('dp');
  });
});

describe('the submit press', () => {
  it('reads Submit again after a solve, and its shortcut in the platform keys', () => {
    expect(submitLabel()).toBe('Submit');
    expect(submitLabel(true)).toBe('Submit again');
    expect([submitShortcut(true), submitShortcut(false)]).toEqual(['⌘↵', 'Ctrl ↵']);
  });

  it('says beside the presses how many cases a busy press runs', () => {
    expect(submittingNote(24)).toBe('Submitting… running all 24 cases');
    expect(submittingNote(null)).toBe('Submitting…');
    expect(runningNote(1)).toBe('Running 1 case…');
    expect(runningNote(3)).toBe('Running 3 cases…');
  });
});

describe('solveClock', () => {
  const made = (over = {}) => ({ attempt: { solved: true, timer_id: 't1', time_to_solve_sec: 1147, ...over } }) as never;

  it('holds the time to solve once the solve stopped the timer', () => {
    expect(solveClock(timer({ stopped_at: '2026-11-11T10:19:07Z' }), made())).toBe(1147);
  });

  it('shows nothing over a running timer, an unsolved attempt or another timer', () => {
    expect(solveClock(timer(), made())).toBeNull();
    expect(solveClock(timer({ stopped_at: '2026-11-11T10:19:07Z' }), made({ solved: false }))).toBeNull();
    expect(solveClock(timer({ stopped_at: '2026-11-11T10:19:07Z' }), made({ timer_id: 't2' }))).toBeNull();
  });
});
