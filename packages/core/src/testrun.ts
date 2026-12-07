import type { components } from './api/schema';
import { argumentsLine, briefOf, failuresFirst, outcomeWord, passedLine, runSummary, type CaseLine } from './caselist';

// a test run, for every platform: the cases a learner edits and what a run
// returned on them, `api/submission.md`, The test run

type Tried = components['schemas']['Tried'];

// the most cases a test run takes, as the engine bounds it
export const TEST_RUN_CASES = 8;

export const TESTCASE = 'Cases';
export const ADD_CASE = 'Add a case';
export const RESET_CASES = 'Reset to the samples';
export const removeCase = (label: string) => `Remove ${label}`;
export const caseName = (index: number) => `Case ${index + 1}`;
// a case of a run still running, in its row's outcome place
export const CASE_RUNNING = 'running…';

// what the Results tab holds mid-run: `web-app/pages/problems/problem/screen.md`
export function resultsShow(running: number | null, ran: boolean): 'empty' | 'pending' | 'stale' | 'run' {
  if (running === null) return ran ? 'run' : 'empty';
  return ran ? 'stale' : 'pending';
}

/** The labels of a running run's pending rows, one per case. */
export const pendingCases = (count: number) => Array.from({ length: count }, (_, index) => caseName(index));
export const ARGUMENTS = 'Arguments';
export const REFERENCE_SILENT =
  'The reference solution gave no answer for these arguments, so nothing was compared. Check that they fit the statement.';
export const notJson = (name: string) => `${name} is not a JSON value.`;
export const NO_CASES = 'Add a case to run.';
/** The note beside the tabs while a run runs. */
export const runningNote = (count: number) => `Running ${count === 1 ? '1 case' : `${count} cases`}…`;
/** The note beside the tabs before a run: how many cases Run takes. */
export const casesNote = (count: number, samples: boolean) =>
  `${count === 1 ? '1' : count} ${samples ? 'sample ' : ''}${count === 1 ? 'case' : 'cases'} · Run checks them`;

/** The parameters of `solve`, read from the statement's signature. Null where the
 * signature is missing or takes a form a field per name cannot hold, such as `*args`. */
export function parameters(signature: string | null | undefined): string[] | null {
  const inside = signature?.match(/def\s+solve\s*\((.*)\)/s)?.[1];
  if (inside === undefined) return null;
  const pieces: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of inside) {
    if ('([{'.includes(char)) depth += 1;
    if (')]}'.includes(char)) depth -= 1;
    if (char === ',' && depth === 0) {
      pieces.push(current);
      current = '';
    } else current += char;
  }
  if (current.trim()) pieces.push(current);
  const names = pieces.map((piece) => piece.split(/[:=]/)[0].trim());
  return names.every((name) => /^[A-Za-z_]\w*$/.test(name)) ? names : null;
}

/** One case as the Testcase tab edits it: a JSON text per parameter, or one
 * text holding the whole argument list where the parameters are unknown. */
export type CaseDraft = string[];

export function caseDraft(args: unknown[], names: string[] | null): CaseDraft {
  return names && names.length === args.length ? args.map((one) => JSON.stringify(one)) : [JSON.stringify(args)];
}

export function blankDraft(names: string[] | null): CaseDraft {
  return names ? names.map(() => '') : ['[]'];
}

/** The field labels a draft is edited under. */
export function fieldNames(draft: CaseDraft, names: string[] | null): string[] {
  return names && names.length === draft.length ? names : [ARGUMENTS];
}

export type Parsed = { ok: true; cases: unknown[][] } | { ok: false; error: string; at: [number, number] };

/** Each draft's arguments, or the first field that does not parse. */
export function parsedCases(drafts: CaseDraft[], names: string[] | null): Parsed {
  if (!drafts.length) return { ok: false, error: NO_CASES, at: [0, 0] };
  const cases: unknown[][] = [];
  for (const [index, draft] of drafts.entries()) {
    const labels = fieldNames(draft, names);
    const values: unknown[] = [];
    for (const [field, text] of draft.entries()) {
      try {
        values.push(JSON.parse(text));
      } catch {
        return { ok: false, error: `${caseName(index)}: ${notJson(labels[field])}`, at: [index, field] };
      }
    }
    if (labels[0] === ARGUMENTS && draft.length === 1) {
      if (!Array.isArray(values[0]))
        return { ok: false, error: `${caseName(index)}: ${ARGUMENTS} must be a JSON array.`, at: [index, 0] };
      cases.push(values[0]);
    } else cases.push(values);
  }
  return { ok: true, cases };
}

export interface TestRunView {
  summary: string;
  // the passes alone, where a phone's strip has no room for the failures
  passed: string;
  // failures first, the first of them what the list opens on
  cases: CaseLine[];
}

/** A test run as the results show it: every case whole, passed or not. */
export function testRunView(cases: Tried[], names: string[] | null = null): TestRunView {
  return {
    summary: runSummary(cases.map((one) => one.outcome ?? null)),
    passed: passedLine(cases.map((one) => one.outcome ?? null)),
    cases: failuresFirst(
      cases.map((one, index) => {
        const answered = one.reference === null || one.reference === 'returned';
        const returned = one.outcome === null || one.outcome === 'passed' || one.outcome === 'wrong';
        const line = {
          outcome: one.outcome ?? null,
          args: argumentsLine(one.args, names),
          expected: answered ? JSON.stringify(one.expected) : null,
          returned: returned ? JSON.stringify(one.returned) : null,
          error: one.error ?? null,
          note: answered ? null : REFERENCE_SILENT,
        };
        return { ...line, label: caseName(index), word: outcomeWord(line.outcome), brief: briefOf(line, one.elapsed_ms) };
      }),
    ),
  };
}

/** Where a browser keeps a problem's edited cases: a draft key, so signing out deletes them. */
export const casesDraftKey = (user: string, problemId: string) => `climb:user:${user}:problem:${problemId}:cases:draft`;

export function isCaseDrafts(value: unknown): value is CaseDraft[] {
  return (
    Array.isArray(value) &&
    value.length <= TEST_RUN_CASES &&
    value.every((one) => Array.isArray(one) && one.every((field) => typeof field === 'string'))
  );
}
