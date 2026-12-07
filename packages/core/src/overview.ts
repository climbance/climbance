import { lastAt } from './account';
import { moduleRowNote, type ModuleRow } from './home';
import type { Board } from './schedule';
import type { components } from './api/schema';
import { cardSteps, opensWhen, type CardStepsView } from './cardsteps';
import { abilityLine, plain, type Stat } from './practice';
import { moduleStats } from './words/home';
import {
  ALGORITHMS_FOUNDATIONS,
  CARD_STEPS,
  STAGE_LINES,
  stepOf,
  FUNDAMENTALS_REFRESHER,
  checkOpensOn,
  easyOpening,
  lastStudied,
  nextStep,
  recallForm,
  reviewDue,
  rungsSolved,
} from './words/pages';

// what Algorithms Overview and Cards say about a card, for both clients:
// `web-app/pages/practice/board/` and `web-app/pages/cards/cards/`

type ListedCard = components['schemas']['ListedCard'];
type Rung = components['schemas']['Rung'];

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
  return waiting ? checkOpensOn(opensWhen(checks[0].opens, now)) : null;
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
    // past Learn the rungs are done with, so their count stays as text alone
    progress: rungs && steps.current === CARD_STEPS[0] ? { solved: rungs.solved, rungs: rungs.rungs } : null,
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

/** The kept cards Cards lists in Kept: those with a review due first, in the pick's order, then by title. */
export function keptCards<C extends Pick<ListedCard, 'title' | 'next_step_order' | 'status'>>(cards: C[]): C[] {
  const order = (one: C) => one.next_step_order ?? Infinity;
  return cards
    .filter((one) => one.status.state === 'graduated')
    .sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title));
}

/** A first visit: no card started, whatever problems were solved. */
export function firstVisit(cards: Pick<ListedCard, 'status'>[]): boolean {
  return cards.every((one) => !one.status.started_at);
}

// the card a first visit starts on: `web-app/pages/practice/board/`
export const FIRST_CARD = 'hashing';

/** The first visit's card: `FIRST_CARD` where listed and open, else the first suggestion. */
export function firstCard<C extends Pick<ListedCard, 'slug' | 'suggestion_rank' | 'waiting'>>(cards: C[]): C | null {
  const named = cards.find((one) => one.slug === FIRST_CARD && one.waiting.length === 0);
  if (named) return named;
  const suggested = cards.filter((one) => one.suggestion_rank != null);
  return suggested.sort((a, b) => a.suggestion_rank! - b.suggestion_rank!)[0] ?? null;
}

/** How many problems open the ladder easy, said once, or null where the first is not easy. */
export function easyLine(rungs: Pick<Rung, 'problem'>[]): string | null {
  const lead = rungs.findIndex((one) => one.problem.difficulty !== 'easy');
  const easy = lead === -1 ? rungs.length : lead;
  return easy > 0 ? easyOpening(easy) : null;
}

/**
 * The first visit's hero note, a line each: the card's description, ended with
 * a full stop only where the easy-problems sentence follows it.
 */
export function heroNote(summary: string, rungs: Pick<Rung, 'problem'>[] | null): string[] {
  const easy = rungs ? easyLine(rungs) : null;
  if (!easy) return [summary];
  return [/[.!?]$/.test(summary) ? summary : `${summary}.`, easy];
}

/** The Cards page's suggestions, at most three, without the hero's card. */
export function overviewSuggestions<C extends Pick<ListedCard, 'slug' | 'suggestion_rank'>>(
  cards: C[],
  hero: string | null,
): C[] {
  return cards
    .filter((one) => one.suggestion_rank != null && one.slug !== hero)
    .sort((a, b) => a.suggestion_rank! - b.suggestion_rank!)
    .slice(0, 3);
}

/** Overview's Fundamentals row: an offer before the module's first answer, its progress after. */
export function fundamentalsRow(b: Pick<Board, 'coreQuestions' | 'attempts'>, row: ModuleRow) {
  const begun = b.coreQuestions().some((q) => q.course === row.c.slug && b.attempts(q).length > 0);
  const [due, held] = moduleStats(row.toReview, row.total);
  const stats: Stat[] = begun ? (row.toReview > 0 ? [due, held] : [held]) : [held];
  return {
    title: ALGORITHMS_FOUNDATIONS,
    note: begun ? moduleRowNote(row) : FUNDAMENTALS_REFRESHER,
    stats,
    progress: begun ? { value: row.passed, total: row.total } : null,
  };
}

/** One stage as How it works explains it: the marks filled up to it, its name and its line. */
export interface StageRow {
  steps: CardStepsView;
  line: string;
}

export function stageRows(): StageRow[] {
  return CARD_STEPS.map((label, at) => ({
    steps: {
      steps: CARD_STEPS.map((one, n) => ({ label: one, mark: n < at ? 'done' : n === at ? 'current' : 'ahead' })),
      current: label,
      spoken: stepOf(at + 1, CARD_STEPS.length, label),
      lapsed: false,
      line: STAGE_LINES[at],
    },
    line: STAGE_LINES[at],
  }));
}

/** How many cards stand at each stage: every card counts once, so the counts add up to the total. */
export function cardCounts(cards: Pick<ListedCard, 'status'>[], now: number) {
  const counts = { total: cards.length, kept: 0, learning: 0, waiting: 0, checking: 0, notStarted: 0 };
  for (const card of cards) {
    const at = cardSteps(card.status, now);
    if (!at) counts.notStarted += 1;
    else if (at.lapsed || at.current === CARD_STEPS[2]) counts.checking += 1;
    else if (at.current === CARD_STEPS[0]) counts.learning += 1;
    else if (at.current === CARD_STEPS[1]) counts.waiting += 1;
    else counts.kept += 1;
  }
  return counts;
}
