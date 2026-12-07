import { lastAt } from './account';
import type { components } from './api/schema';
import { cardSteps, type CardStepsView } from './cardsteps';
import { abilityLine, plain } from './practice';
import { checkOpensOn, lastStudied, nextStep, recallForm, reviewDue, rungsSolved } from './words/pages';

// what Algorithms Overview and Cards say about a card, for both clients:
// `web-app/pages/practice/board/` and `web-app/pages/cards/cards/`

type ListedCard = components['schemas']['ListedCard'];

/** A started card's part of its row. */
export interface StartedItem {
  last: string | null;
  steps: CardStepsView;
  // the rungs and the next step, or a kept card's review alone
  line: string | null;
  progress: { solved: number; rungs: number } | null;
  ability: string | null;
}

/** One card as its row reads, the same on Overview and Cards. */
export interface CardItemView {
  slug: string;
  // a title prefix no other card shares stands alone as the name
  name: string;
  summary: string;
  requires: string[];
  started: StartedItem | null;
}

// the pick's rank of a graduated form's due review: `api/pick.md`
const DUE_REVIEW = 3;

const shortDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** The card's next act now, else the day its check opens, else null. */
export function nextPart(card: Pick<ListedCard, 'next_step' | 'status'>, now: number): string | null {
  const step = card.next_step;
  if (step) {
    if (step.rank === DUE_REVIEW && step.template_title) return reviewDue(step.template_title);
    if (step.problem_title) return nextStep(step.problem_title);
    if (step.template_title) return nextStep(recallForm(step.template_title));
    return null;
  }
  const checks = card.status.checks ?? [];
  const waiting = checks.length > 0 && checks.every((one) => now < Date.parse(one.opens));
  return waiting ? checkOpensOn(shortDay(checks[0].opens)) : null;
}

function startedItem(card: ListedCard, now: number): StartedItem | null {
  const steps = cardSteps(card.status, now);
  if (!steps) return null;
  const { status } = card;
  const last = status.last_at ?? status.started_at;
  const ladder = status.ladder;
  const kept = status.state === 'graduated';
  const rungs = !kept && ladder && ladder.rungs > 0 ? ladder : null;
  const line = [rungs && rungsSolved(rungs.solved, rungs.rungs), nextPart(card, now)].filter(Boolean).join(' · ');
  return {
    last: last ? lastStudied(lastAt(last, now)) : null,
    steps,
    line: line || null,
    progress: rungs && { solved: rungs.solved, rungs: rungs.rungs },
    ability: abilityLine(card.ability),
  };
}

/** Every card's row, in the order given. */
export function cardItems(cards: ListedCard[], now: number): CardItemView[] {
  // several cards can share a prefix, such as "DP", and keep their full titles
  const prefixes = new Map<string, number>();
  for (const card of cards) {
    const [prefix] = card.title.split(': ');
    prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
  }
  return cards.map((card) => {
    const [prefix, ...rest] = card.title.split(': ');
    const subtitle = prefixes.get(prefix) === 1 ? rest.join(': ') : '';
    return {
      slug: card.slug,
      name: subtitle ? prefix : card.title,
      summary:
        card.description ??
        (subtitle ? subtitle.charAt(0).toUpperCase() + subtitle.slice(1) : plain(card.trigger).split(/(?<=[.!?])\s+/, 1)[0]),
      requires: card.requires,
      started: startedItem(card, now),
    };
  });
}

const activity = ({ status }: Pick<ListedCard, 'status'>) => Date.parse(status.last_at ?? status.started_at ?? '') || 0;

/**
 * The cards Continue studying lists, as the pick would serve them: the
 * engine's flag, ordered by each card's next step, the cards with nothing to
 * do now last and the most recently studied first among them.
 */
export function continuing<C extends Pick<ListedCard, 'continue_studying' | 'next_step_order' | 'status'>>(
  cards: C[],
): C[] {
  const order = (one: C) => one.next_step_order ?? Infinity;
  return cards
    .filter((one) => one.continue_studying)
    .sort((a, b) => order(a) - order(b) || activity(b) - activity(a));
}
