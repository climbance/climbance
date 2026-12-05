import type { components } from './api/schema';
import { OUTCOME_LABELS } from './recall';
import { severest } from './sitting';

// a test run, for every platform: the cases a learner edits and what a run
// returned on them, `api/submission.md`, The test run

type Tried = components['schemas']['Tried'];
type Outcome = components['schemas']['CaseOutcome'];

// the most cases a test run takes, as the engine bounds it
export const TEST_RUN_CASES = 8;

export const TESTCASE = 'Testcase';
export const ADD_CASE = 'Add a case';
export const RESET_CASES = 'Reset to the samples';
export const removeCase = (label: string) => `Remove ${label}`;
export const caseName = (index: number) => `Case ${index + 1}`;
export const ARGUMENTS = 'Arguments';
export const NOT_CHECKED = 'not checked';
export const REFERENCE_SILENT =
  'The reference solution gave no answer for these arguments, so nothing was compared. Check that they fit the statement.';
export const notJson = (name: string) => `${name} is not a JSON value.`;
export const NO_CASES = 'Add a case to run.';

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
  overall: Outcome | undefined;
  cases: {
    label: string;
    outcome: Outcome | null;
    outcomeLabel: string;
    args: unknown[];
    // null where the reference gave no answer
    expectedText: string | null;
    // what the code returned, where it returned anything
    returnedText: string | null;
    error: string | null;
    note: string | null;
  }[];
}

/** A test run as the results show it: every case whole, passed or not. */
export function testRunView(cases: Tried[]): TestRunView {
  const passed = cases.filter((one) => one.outcome === 'passed').length;
  const unchecked = cases.filter((one) => one.outcome === null).length;
  const decided = cases.flatMap((one) => (one.outcome ? [{ outcome: one.outcome }] : []));
  return {
    summary: `${passed} of ${cases.length} cases passed${unchecked ? `, ${unchecked} ${NOT_CHECKED}` : ''}`,
    overall: severest(decided),
    cases: cases.map((one, index) => {
      const answered = one.reference === null || one.reference === 'returned';
      const returned = one.outcome === null || one.outcome === 'passed' || one.outcome === 'wrong';
      return {
        label: caseName(index),
        outcome: one.outcome ?? null,
        outcomeLabel: one.outcome ? OUTCOME_LABELS[one.outcome] : NOT_CHECKED,
        args: one.args,
        expectedText: answered ? JSON.stringify(one.expected) : null,
        returnedText: returned ? JSON.stringify(one.returned) : null,
        error: one.error ?? null,
        note: answered ? null : REFERENCE_SILENT,
      };
    }),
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
