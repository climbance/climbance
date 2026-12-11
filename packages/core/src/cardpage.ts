import type { components } from './api/schema';
import type { Course } from './types';
import { cardNextLine, cardSteps, type CardStepsView } from './cardsteps';
import { cardSubtopics, type PairedSubtopic } from './pairing';
import { RECALL_THIS, RECALL_TITLE } from './recall';
import { cardBrief, cardProgress, recallFacts, templateView } from './practice';
import {
  BAR_CHECKS,
  BAR_REQUIRED,
  cardKnowledgeLink,
  FORM_HARD,
  FORM_NO_CASES_SHORT,
  formNumber,
  GOAL_CHECK,
  GOAL_CHECK_AGAIN,
  GOAL_KEPT,
  GOAL_LEARN,
  GOAL_WAIT,
  NEXT_FORM,
  NEXT_PROBE,
  NEVER_RECALLED,
  NEXT_RUNG,
  panelCounts,
  RECALL_A_FORM_ANYWAY,
  RUNG_NEXT,
  rungRecordLabel,
  SOLVE_A_PROBE,
  SOLVE_THE_PROBLEM,
  waitLine,
} from './words/pages';

// what the card's page draws from one `Studied`: `web-app/pages/cards/card/`

type Studied = components['schemas']['Studied'];

/** One rung under a form it practises, with its record once a run is open. */
interface FormRung {
  problemSlug: string;
  title: string;
  difficulty: string | null;
  required: boolean;
  need: 'required' | 'optional';
  // null before a run, since a solve before it counts for nothing
  status: { mark: 'solved' | 'next' | null; label: string } | null;
}

/** One template as the card's page draws it: a form card in the forms grid. */
export interface FormCard {
  id: string;
  slug: string;
  label: string;
  title: string;
  trigger: string;
  badges: string[];
  status: string;
  recallable: boolean;
  unchecked: string | null;
  reveal: string;
  code: string;
  notes: string | null;
  cites: string[];
  // the brief's Open section, on an optional form: the hard form it answers
  hard: { label: string; text: string } | null;
  // the rungs whose templates include this one, in the ladder's order
  rungs: FormRung[];
  gap: boolean;
}

export function formCards(studied: Studied, now: number): FormCard[] {
  const open = cardBrief(studied.card.brief).open;
  const recall = new Map(studied.recall.map((one) => [one.template_id, one]));
  const gaps = new Set(studied.gaps.map((one) => one.template_id));
  const next = studied.run ? cardProgress(studied).next?.problemSlug : undefined;
  const status = (rung: Studied['rungs'][number]): FormRung['status'] => {
    if (!studied.run) return null;
    if (rung.solved) return { mark: 'solved', label: rungRecordLabel(true) };
    if (rung.problem.slug === next) return { mark: 'next', label: RUNG_NEXT };
    return { mark: null, label: rungRecordLabel(false) };
  };
  return studied.card.templates.map((template, n) => {
    const recalled = recall.get(template.id);
    const view = templateView(template, recalled, now);
    return {
      id: template.id,
      slug: template.slug,
      label: formNumber(n + 1),
      title: template.title,
      trigger: template.trigger,
      badges: view.badges,
      // short: the strip names the form beside it
      status: view.recallable ? (recallFacts(recalled, now) ?? NEVER_RECALLED) : FORM_NO_CASES_SHORT,
      recallable: view.recallable,
      unchecked: view.unchecked,
      reveal: view.reveal,
      code: template.code,
      notes: template.notes ?? null,
      cites: template.cites ?? [],
      hard: template.optional && open ? { label: FORM_HARD, text: open } : null,
      rungs: studied.rungs
        .filter((rung) => rung.templates.includes(template.id))
        .map((rung) => ({
          problemSlug: rung.problem.slug,
          title: rung.problem.title,
          difficulty: rung.problem.difficulty ?? null,
          required: rung.required,
          need: rung.required ? 'required' : 'optional',
          status: status(rung),
        })),
      gap: gaps.has(template.id),
    };
  });
}

/**
 * The knowledge page a card's "Before you solve" links to: the subtopic naming
 * the card's technique, the primary module's first. Its concepts hold the
 * complexity and the pitfalls a brief leaves out, as `card-author` gives.
 */
export function cardKnowledge(
  courses: Course[],
  card: { technique: string; module: string },
): { subtopic: PairedSubtopic; label: string } | null {
  const [subtopic] = cardSubtopics(courses, card);
  return subtopic ? { subtopic, label: cardKnowledgeLink(subtopic.title) } : null;
}

/** Where a press on the card's panel leads: a rung or a probe, or a recall of one form or of any. */
export type PanelAct =
  | { kind: 'problem'; problemSlug: string }
  // a form's slug, as the recall's route names it, or null for any form
  | { kind: 'recall'; template: string | null };

/** A started card's panel: its step, the step's goal, the one next act and the counts. */
export interface CardPanel {
  steps: CardStepsView;
  goal: string;
  // exactly one bar, on Learn and Check; Wait and Kept read a line instead
  bar: { value: number; total: number; label: string; text: string } | null;
  line: string | null;
  next: { eyebrow: string; title: string; label: string; act: PanelAct } | null;
  secondary: { label: string; act: PanelAct } | null;
  counts: string;
}

const DAY = 86_400_000;
const bar = (value: number, total: number, label: string) => ({ value, total, label, text: `${value} of ${total} ${label}` });
// the step's place on the strip: Learn, Wait, Check, Kept
const WAIT = 1;

/**
 * The panel of a started card, null before the start. A form has passed its
 * spaced check once it was recalled and no check of it is waited for: a pass
 * needs a recall rated Good, and any review gives a form a check, so a form
 * never recalled has not passed. `api/card-states.md`
 */
export function cardPanel(studied: Studied, now: number): CardPanel | null {
  if (!studied.run) return null;
  const status = studied.status;
  const steps = cardSteps(status, now);
  if (!steps) return null;
  const byId = new Map(studied.card.templates.map((one) => [one.id, one]));
  const recallable = studied.card.templates.filter((one) => (one.cases ?? []).length > 0);
  const recalled = new Set(studied.recall.filter((one) => one.last_at !== null).map((one) => one.template_id));
  const waiting = new Set(status.checks.map((one) => one.template_id));
  const passed = recallable.filter((one) => recalled.has(one.id) && !waiting.has(one.id)).length;
  const progress = cardProgress(studied);
  const counts = panelCounts(
    { solved: progress.solved, total: progress.rungs },
    { recalled: progress.recalled, total: progress.forms },
    progress.probes,
    status.lapses.length,
  );
  const recallAny = progress.recallable ? { act: { kind: 'recall', template: null } as const } : null;
  const probe = studied.probes.find((one) => !one.attempted) ?? studied.probes[0];
  const probeAct = probe && status.probe_left ? { kind: 'problem' as const, problemSlug: probe.problem.slug } : null;

  if (status.state === 'acquiring') {
    const ladder = status.ladder;
    return {
      steps,
      goal: GOAL_LEARN,
      bar: ladder && ladder.required > 0 ? bar(ladder.required_solved, ladder.required, BAR_REQUIRED) : null,
      line: null,
      next: progress.next && {
        eyebrow: NEXT_RUNG,
        title: progress.next.title,
        label: SOLVE_THE_PROBLEM,
        act: { kind: 'problem', problemSlug: progress.next.problemSlug },
      },
      secondary: recallAny && { label: RECALL_TITLE, ...recallAny },
      counts,
    };
  }
  if (status.state === 'graduated') {
    return {
      steps,
      goal: GOAL_KEPT,
      bar: null,
      line: cardNextLine(status.next, now),
      next: null,
      secondary: recallAny && { label: RECALL_TITLE, ...recallAny },
      counts,
    };
  }
  // consolidating on Wait: every check waited for is still closed
  if (steps.steps.findIndex((one) => one.mark === 'current') === WAIT) {
    const opens = Date.parse(status.checks[0].opens);
    return {
      steps,
      goal: GOAL_WAIT,
      bar: null,
      line: waitLine(new Date(opens).toLocaleDateString(), Math.ceil((opens - now) / DAY), passed === 0),
      next: null,
      secondary: recallAny && { label: RECALL_A_FORM_ANYWAY, ...recallAny },
      counts,
    };
  }
  // Check, or a lapsed card checked again: the open check first, else a form never recalled
  const open = status.checks.find((one) => Date.parse(one.opens) <= now)?.template_id;
  const form = open ?? recallable.find((one) => !recalled.has(one.id) && !waiting.has(one.id))?.id;
  const next = form
    ? {
        eyebrow: NEXT_FORM,
        title: byId.get(form)?.title ?? form,
        label: RECALL_THIS,
        act: { kind: 'recall' as const, template: byId.get(form)?.slug ?? form },
      }
    : probeAct && probe
      ? { eyebrow: NEXT_PROBE, title: probe.problem.title, label: SOLVE_A_PROBE, act: probeAct }
      : null;
  return {
    steps,
    goal: status.state === 'lapsed' ? GOAL_CHECK_AGAIN : GOAL_CHECK,
    bar: recallable.length > 0 ? bar(passed, recallable.length, BAR_CHECKS) : null,
    line: status.state === 'lapsed' ? steps.line : null,
    next,
    secondary: form && probeAct ? { label: SOLVE_A_PROBE, act: probeAct } : null,
    counts,
  };
}
