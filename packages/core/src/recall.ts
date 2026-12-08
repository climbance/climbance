import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import type { Outcome } from './sittingrun';
import { A_FORM } from './words/pages';

// the recall trainer, for every platform: `flows/recalling-a-template.md`

type Hint = components['schemas']['Hint'];
type CaseResult = components['schemas']['CaseResult'];
type RecallAttempt = components['schemas']['RecallAttempt'];
type Prompted = components['schemas']['Prompted'];

// the hints the trainer offers before a run: the form shows only after one,
// in its own pane. `form` stays a Hint for the attempts that took it
export const HINTS: Hint[] = ['notes'];
export const HINT_NAMES: Record<Hint, string> = { notes: 'the notes', form: 'the form' };

export const nextHint = (taken: Hint[]): Hint | null => HINTS[taken.length] ?? null;

// the signature, and the file otherwise blank: `cli/generation/test-cases.md` gives why the
// parameter order is stated rather than inferred
export const recallBlank = (signature: string) => `${signature}\n    `;

/** Whether the form this recall asks for is the card's optional one. */
export const recallOptional = (prompt: Prompted | undefined): boolean =>
  prompt?.templates.some((one) => one.slug === prompt.template_slug && one.optional) ?? false;

// a wrong answer and a timeout read apart, in the order `cli/generation/verification-runs.md` folds a run by
export const OUTCOME_LABELS = {
  passed: 'passed',
  wrong: 'wrong answer',
  timeout: 'timed out',
  crashed: 'crashed',
} as const;
export const SEVEREST = ['crashed', 'wrong', 'timeout', 'passed'] as const;

/** The mix of failures in words, since a strip of marks carries it in colour alone. */
export function failures(results: CaseResult[]): string[] {
  return SEVEREST.filter((outcome) => outcome !== 'passed')
    .map((outcome) => [outcome, results.filter((one) => one.outcome === outcome).length] as const)
    .filter(([, count]) => count > 0)
    .map(([outcome, count]) => `${count} ${OUTCOME_LABELS[outcome]}`);
}

export const RECALL_TITLE = 'Recall a form';
export const RECALL_THIS = 'Recall this form';
export const RECALL_TRIGGER = 'When to reach for it';
export const RECALL_OPTIONAL = 'optional';
const RECALL_NO_CASES = 'no cases';
export const RUN = 'Run';
export const recallRefused = (why: string) => `The recall did not run: ${why}`;
export const RECALL_FORM = 'The form';
export const BACK_TO_CARD = 'Back to the card';

// the trainer's requests: a hint at a time, the run with the hints taken, and
// the form revealed after a run. Each returns a value or a refusal in words
const path = (slug: string, template: string) => ({ slug, template_slug: template });

export async function requestHint(
  client: EngineClient,
  slug: string,
  template: string,
  hint: Hint,
): Promise<Outcome<{ hint: Hint; text: string }>> {
  try {
    const { data, error } = await client.GET('/api/cards/{slug}/recall/{template_slug}/hints/{hint}', {
      params: { path: { ...path(slug, template), hint } },
    });
    return data ? { ok: true, value: { hint: data.hint, text: data.text } } : { ok: false, refused: described(error) };
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}

export async function runRecall(
  client: EngineClient,
  slug: string,
  template: string,
  code: string,
  hints: Hint[],
): Promise<Outcome<RecallAttempt>> {
  try {
    const { data, error } = await client.POST('/api/cards/{slug}/recall/{template_slug}', {
      params: { path: path(slug, template) },
      body: { code, hints },
    });
    return data ? { ok: true, value: data } : { ok: false, refused: described(error) };
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}

/** The form a run revealed on a press, or null where the engine gave none. */
export async function revealForm(client: EngineClient, slug: string, template: string): Promise<string | null> {
  const shown = await requestHint(client, slug, template, 'form');
  return shown.ok ? shown.value.text : null;
}

/** One entry of the trainer's menu: a template no case checks is named and never offered. */
interface RecallMenuItem {
  slug: string;
  title: string;
  note: string | null;
  current: boolean;
  enabled: boolean;
}

export function recallMenu(prompt: Pick<Prompted, 'templates' | 'template_slug'>): {
  here: string;
  items: RecallMenuItem[];
} {
  const items = prompt.templates.map((one) => ({
    slug: one.slug,
    title: one.title,
    note: !one.recallable ? RECALL_NO_CASES : one.optional ? RECALL_OPTIONAL : null,
    current: one.slug === prompt.template_slug,
    enabled: one.recallable,
  }));
  // the press names the form being recalled, and a form when none is named
  return { here: items.find((one) => one.current)?.title ?? A_FORM, items };
}
