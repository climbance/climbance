import type { components } from './api/schema';
import type { Course } from './types';
import { cardSubtopics, type PairedSubtopic } from './pairing';
import { cardBrief, cardProgress, templateView } from './practice';
import { cardKnowledgeLink, FORM_HARD, formNumber, RUNG_NEXT, rungRecordLabel } from './words/pages';

// what the card's page draws from one `Studied`: `web-app/pages/cards/card/`

type Studied = components['schemas']['Studied'];

/** One rung under a form it practises, with its record once a run is open. */
export interface FormRung {
  problemId: string;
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
  const next = studied.run ? cardProgress(studied).next?.problemId : undefined;
  const status = (rung: Studied['rungs'][number]): FormRung['status'] => {
    if (!studied.run) return null;
    if (rung.solved) return { mark: 'solved', label: rungRecordLabel(true) };
    if (rung.problem.id === next) return { mark: 'next', label: RUNG_NEXT };
    return { mark: null, label: rungRecordLabel(false) };
  };
  return studied.card.templates.map((template, n) => {
    const view = templateView(template, recall.get(template.id), now);
    return {
      id: template.id,
      slug: template.slug,
      label: formNumber(n + 1),
      title: template.title,
      trigger: template.trigger,
      badges: view.badges,
      status: view.status,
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
          problemId: rung.problem.id,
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
