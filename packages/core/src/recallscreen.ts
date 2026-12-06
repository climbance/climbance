import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import { HINT_NAMES, OUTCOME_LABELS } from './recall';
import type { Outcome } from './sittingrun';

// the recall screen's words and readings, for every platform:
// `web-app/pages/cards/recall/`

type Hint = components['schemas']['Hint'];
type CaseResult = components['schemas']['CaseResult'];
type Prompted = components['schemas']['Prompted'];
type ShownCase = components['schemas']['ShownCase'];
type RecallPractice = components['schemas']['RecallPractice'];

export const RECALL_YOURS = 'Your recall';
export const RUN_CASES = 'Run the cases';
export const RUN_PRACTICE = 'Run (practice)';
export const RUNNING = 'Running…';
export const FORM_LATER = 'The form appears here after you run.';
export const NOT_YET = 'Not quite yet. Try again as practice, or show the form to compare.';
export const PRACTISING_FORM = 'Practising. The graded result stands. Show the form when you want to compare.';
export const TRY_AGAIN = 'Try again (practice)';
export const SHOW_THE_FORM = 'Show the form';
export const RECALL_ANOTHER_FORM = 'Recall another form';
export const CASE_DETAILS = 'Case details';
export const HIDE_DETAILS = 'Hide details';
export const PRACTISING = 'Practice: a run here never changes the graded result or the spaced check.';
export const DIFFERENT_APPROACH = 'Your version takes a different approach; compare it with the form.';
export const takeHintLabel = (hint: Hint) => `Show ${HINT_NAMES[hint]}`;
export const hintShown = (hint: Hint) => (hint === 'notes' ? 'The notes' : 'The form');

const cases = (n: number) => (n === 1 ? '1 case' : `${n} cases`);

/** The header's place: which form of the card, withheld on a drawn recall,
 * where the number would name the form asked for. */
export function recallPlace(prompt: Pick<Prompted, 'templates' | 'template_slug'>, drawn: boolean): string {
  if (drawn) return 'Recall';
  const at = prompt.templates.findIndex((one) => one.slug === prompt.template_slug);
  return `Recall · Form ${at + 1} of ${prompt.templates.length}`;
}

export const beforeRun = (n: number) => `From memory. Running checks it against ${cases(n)}.`;

export interface RecallVerdict {
  passed: boolean;
  text: string;
}

export function recallVerdict(results: CaseResult[]): RecallVerdict {
  const passed = results.filter((one) => one.outcome === 'passed').length;
  const all = results.length > 0 && passed === results.length;
  return {
    passed: all,
    text: all ? `Recalled: ${passed} of ${cases(results.length)}` : `Not recalled: ${passed} of ${cases(results.length)}`,
  };
}

// the passes first, then each failure in one fixed order, in the footer and the
// case details alike
const ORDER = ['passed', 'wrong', 'timeout', 'crashed'] as const;

/** The left footer's line after a run: the passes, each failure in words, and
 * the hints taken, since a pass with hints is a pass with hints. */
export function recallSummary(results: CaseResult[], hints: Hint[]): string {
  const count = (outcome: (typeof ORDER)[number]) => results.filter((one) => one.outcome === outcome).length;
  const failed = ORDER.slice(1)
    .filter((outcome) => count(outcome) > 0)
    .map((outcome) => `${count(outcome)} ${OUTCOME_LABELS[outcome]}`);
  const taken = hints.length ? `with ${hints.map((one) => HINT_NAMES[one]).join(' and ')}` : 'no hint taken';
  return [`${count('passed')} of ${results.length} passed`, ...failed, taken].join(' · ');
}

/** The left footer's line while practising: the last practice run, and that
 * the graded recall stands. */
export function practiceLine(results: CaseResult[] | null): string {
  if (results === null) return PRACTISING;
  const passed = results.filter((one) => one.outcome === 'passed').length;
  return `Practice: ${passed} of ${cases(results.length)} passed · the graded result stands`;
}

// the check never opens within three days of the last review: `api/template-schedule.md`
const CHECK_FLOOR_MS = 3 * 86_400_000;

const shortDay = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** What the graded recall did to the form's spaced check. A recall is a
 * review, and a pass with no hint at an open check passes it. */
export function recallConsequence(
  ran: { created_at: string; cold: boolean },
  checkOpens: string | null | undefined,
): string {
  const at = Date.parse(ran.created_at);
  if (checkOpens && ran.cold && at >= Date.parse(checkOpens)) return 'This recall passes the spaced check.';
  if (!checkOpens) return 'It counts as a review of this form.';
  return `The check moves to ${shortDay(at + CHECK_FLOOR_MS)} or later.`;
}

export interface CaseRow {
  label: string;
  passed: boolean;
  // the outcome in words, so colour is never the only signal
  outcome: string;
  args: string | null;
  expected: string | null;
  returned: string | null;
  error: string | null;
}

const shown = (value: unknown) => JSON.stringify(value);

/** One row a case, joining a run's results to the prompt's cases by position,
 * in the summary's order: the passes, then each failure. */
export function caseRows(results: CaseResult[], known: ShownCase[]): CaseRow[] {
  const rank = (one: CaseResult) => ORDER.indexOf(one.outcome);
  const rows = results.map((one, position) => {
    const it = known[Number(one.case_id)] ?? known[position];
    return {
      label: `Case ${position + 1}`,
      passed: one.outcome === 'passed',
      outcome: OUTCOME_LABELS[one.outcome],
      args: it ? it.args.map(shown).join(', ') : null,
      expected: it ? shown(it.expected) : null,
      returned: one.returned ?? null,
      error: one.error ?? null,
      rank: rank(one),
    };
  });
  // a stable sort keeps the cases' own order within one outcome
  return rows.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...row }) => row);
}

export interface LineComparison {
  // 2 × the lines both versions share, over the lines of both: difflib's ratio
  similarity: number;
  // highlighted only where the versions are alike enough to read as one form
  similar: boolean;
  differing: number;
}

const SIMILAR = 0.6;

// trailing space and blank lines say nothing about the form; each kept line
// carries its 1-based number in the code
const lines = (code: string) =>
  code
    .split('\n')
    .map((text, at) => ({ text: text.trimEnd(), number: at + 1 }))
    .filter((one) => one.text.trim() !== '');

/** The lines of each version outside the longest run of lines both share,
 * by their numbers in the code. */
export function differingLines(yours: string, form: string): { yours: number[]; form: number[] } {
  const a = lines(yours);
  const b = lines(form);
  const table = a.map(() => new Array<number>(b.length + 1).fill(0));
  table.push(new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i][j] = a[i].text === b[j].text ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const out = { yours: [] as number[], form: [] as number[] };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].text === b[j].text) [i, j] = [i + 1, j + 1];
    else if (table[i + 1][j] >= table[i][j + 1]) out.yours.push(a[i++].number);
    else out.form.push(b[j++].number);
  }
  out.yours.push(...a.slice(i).map((one) => one.number));
  out.form.push(...b.slice(j).map((one) => one.number));
  return out;
}

/** How far a recall is from the form, by the longest run of lines both share. */
export function compareLines(yours: string, form: string): LineComparison {
  const kept = lines(yours).length + lines(form).length;
  const apart = differingLines(yours, form);
  const shared = (kept - apart.yours.length - apart.form.length) / 2;
  const similarity = kept === 0 ? 1 : (2 * shared) / kept;
  return {
    similarity,
    similar: similarity >= SIMILAR,
    differing: Math.max(apart.yours.length, apart.form.length),
  };
}

export const linesDiffer = (n: number) =>
  n === 0 ? 'Your version matches the form line for line.' : `${n} ${n === 1 ? 'line differs' : 'lines differ'} from the form.`;

/** A practice run: the form run again after its graded recall, read by no schedule. */
export async function runPractice(
  client: EngineClient,
  slug: string,
  template: string,
  code: string,
): Promise<Outcome<RecallPractice>> {
  try {
    const { data, error } = await client.POST('/api/cards/{slug}/recall/{template_slug}/practice', {
      params: { path: { slug, template_slug: template } },
      body: { code },
    });
    return data ? { ok: true, value: data } : { ok: false, refused: described(error) };
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}
