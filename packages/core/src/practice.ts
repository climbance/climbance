import { lastAt } from './account';
import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import { lessonParts } from './lessontext';
import type { Outcome } from './sittingrun';
import {
  CARD_BRIEF,
  CARD_OPTIONAL,
  cardsOffered,
  FORM_NO_CASES,
  NEVER_RECALLED,
  FORM_UNCHECKED,
  NO_DIFFICULTY,
  PICK_CHECK_OPEN,
  PICK_CHECK_OWED,
  PICK_HEADING,
  PICK_PROBE,
  pickReviewRecall,
  pickReviewSitting,
  pickRung,
  PICK_START,
  PROCEDURE,
  studyingSince,
  BRIEF_CORE_IDEA,
  BRIEF_MENTAL_MODEL,
  BRIEF_DECISION_AXES,
  BRIEF_OUT_OF_SCOPE,
  BRIEF_OPEN,
  techniquesLine,
} from './words/pages';

// what the board and the cards list say, for every platform

type ListedCard = components['schemas']['ListedCard'];
type BoardPick = components['schemas']['BoardPick'];
type Recalled = components['schemas']['Recalled'];
type Picked = components['schemas']['Picked'];
type Template = components['schemas']['Template'];

export interface Stat {
  label: string;
  value: string | number;
}

/** What the user has done on one problem, as the line above its statement reads. */
const solvedTimes = (n: number) =>
  n === 0 ? 'not solved yet' : n === 1 ? 'solved once' : n === 2 ? 'solved twice' : `solved ${n} times`;

export function problemTried(
  picked: Pick<Picked, 'attempt_count' | 'solved_count' | 'last_attempt_at'>,
  now: number,
): string {
  if (picked.attempt_count === 0) return 'never attempted';
  const attempts = picked.attempt_count === 1 ? '1 attempt' : `${picked.attempt_count} attempts`;
  return `${attempts} · ${solvedTimes(picked.solved_count)} · last tried ${lastAt(picked.last_attempt_at, now)}`;
}

/**
 * The cards a problem's page offers: those teaching `technique`, the one the
 * pick came from, or else any of the problem's own. A card on a narrower
 * technique teaches its family too, as the cards list groups it.
 */
export function problemCards<C extends Pick<ListedCard, 'technique' | 'family'>>(
  cards: C[],
  techniques: string[],
  technique: string | null,
): C[] {
  const asked = technique === null ? techniques : [technique];
  return cards.filter((card) => asked.includes(card.technique) || asked.includes(card.family));
}

/**
 * A technique's cards as the cards list reads them, in its order: `taught` is
 * what the engine names as teaching the technique or a narrower one.
 */
export function techniqueCards<T extends ListedCard>(listed: T[], taught: { slug: string }[]): T[] {
  const slugs = new Set(taught.map((one) => one.slug));
  return listed.filter((card) => slugs.has(card.slug));
}

/** Markdown with its marks dropped, for a preview too short to render it. */
export function plain(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A template's last recall. A hinted pass is not a pass, so the hints read beside it. */
export function recallLine(one: Recalled | undefined, now: number): string {
  const facts = recallFacts(one, now);
  return facts === null ? NEVER_RECALLED : `Recalled ${facts}`;
}

/** The last recall without its verb, where a strip already names the form: null when never recalled. */
export function recallFacts(one: Recalled | undefined, now: number): string | null {
  if (one === undefined || one.last_at === null) return null;
  const n = one.hints.length;
  const hints = n === 0 ? 'no hint taken' : n === 1 ? '1 hint' : `${n} hints`;
  return `${lastAt(one.last_at, now)} · ${one.verified ? 'passed' : 'failed'} · ${hints}`;
}

/** How a card shows one template, on both clients, before the form is revealed. */
interface TemplateView {
  recallable: boolean; // a template no case checks is read and never recalled: `content-repo/cards.md`
  badges: string[];
  status: string; // how its recall has gone, or why it has none
  unchecked: string | null; // said where the recall press would sit
  reveal: string;
}

export function templateView(
  template: Pick<Template, 'cases' | 'optional' | 'kind' | 'code'>,
  recalled: Recalled | undefined,
  now: number,
): TemplateView {
  const recallable = (template.cases ?? []).length > 0;
  return {
    recallable,
    badges: [template.optional ? CARD_OPTIONAL : null, template.kind === 'procedure' ? PROCEDURE : null].filter(
      (one): one is string => one !== null,
    ),
    status: recallable ? recallLine(recalled, now) : FORM_NO_CASES,
    unchecked: recallable ? null : FORM_UNCHECKED,
    reveal: revealLabel(template.code),
  };
}

/** A problem's facts, in the one line above its statement or its retired record. */
interface ProblemFacts<C> {
  difficulty: string;
  techniques: string;
  tried: string;
  cards: C[];
  cardsLabel: string | null;
}

export function problemFacts<C extends Pick<ListedCard, 'technique' | 'family'>>(
  picked: Pick<Picked, 'difficulty' | 'techniques' | 'attempt_count' | 'solved_count' | 'last_attempt_at'>,
  cards: C[],
  technique: string | null,
  now: number,
): ProblemFacts<C> {
  const offered = problemCards(cards, picked.techniques, technique);
  return {
    difficulty: picked.difficulty ?? NO_DIFFICULTY,
    techniques: techniquesLine(picked.techniques),
    tried: problemTried(picked, now),
    cards: offered,
    cardsLabel: offered.length ? cardsOffered(offered.length) : null,
  };
}

/** The press covering a form: its length, and nothing of the form. */
export function revealLabel(code: string): string {
  const lines = code.trimEnd().split('\n').length;
  return `Reveal the form · ${lines === 1 ? '1 line' : `${lines} lines`}`;
}

/** Why a read of `what` failed. With no connection, the device holds no copy to show instead. */
export function readFailure(what: string, error: string): string {
  if (/network request failed|failed to fetch|timed? ?out|offline/i.test(error)) {
    return `No connection, and this device holds no copy of ${what}.`;
  }
  return `${what[0].toUpperCase()}${what.slice(1)} did not load: ${error}`;
}

// a page's reading before its content, the same on both clients
export const loadingLine = (what: string) => `Loading ${what}…`;
export const RETRY = 'Retry';

type Studied = components['schemas']['Studied'];

export const LADDER_GAP = 'gap';
export const PROBES_TITLE = 'Probes';

export const RUN_START_NOTE =
  "Solve this card's problems, then check a few days later that it stuck. Only problems you solve after starting count.";
export const RUN_START = 'Start studying this card';
export const runStartRefused = (error: string) => `The card did not start: ${error}`;

/** What a run has reached on a card: the rungs solved, the forms recalled, the probes drawn and the rung next. */
interface CardProgress {
  solved: number;
  rungs: number;
  recalled: number;
  forms: number;
  probes: number;
  // the first unsolved required rung, else the first unsolved, in the ladder's order
  next: { problemId: string; title: string } | null;
  // a recall is offered where some template carries cases to check it
  recallable: boolean;
}

// the engine's `next_rung`: the opening easy rung, required, then optional, then
// a skipped rung, each in the ladder's order. `opening` is read from the whole ladder
function nextOf(rungs: Studied['rungs'], opening = openingOf(rungs)): { problemId: string; title: string } | null {
  const open = rungs.filter((one) => !one.solved);
  const next =
    open.find((one) => !one.skipped && (one.required || one.problem.id === opening)) ??
    open.find((one) => !one.skipped) ??
    open.find((one) => one.required) ??
    open[0];
  return next ? { problemId: next.problem.id, title: next.problem.title } : null;
}

const openingOf = (rungs: Studied['rungs']): string | null =>
  rungs[0]?.problem.difficulty === 'easy' ? rungs[0].problem.id : null;

export function cardProgress(studied: Studied): CardProgress {
  const open = studied.rungs.filter((one) => !one.solved);
  return {
    solved: studied.rungs.length - open.length,
    rungs: studied.rungs.length,
    recalled: studied.recall.filter((one) => one.last_at !== null).length,
    forms: studied.card.templates.length,
    probes: studied.probes.length,
    next: nextOf(studied.rungs),
    recallable: studied.card.templates.some((one) => (one.cases ?? []).length > 0),
  };
}

/** The rung an ended sitting offers beside the way back: the card's next, never the problem just sat. */
export function rungAfter(studied: Studied, problemId: string): { problemId: string; title: string } | null {
  if (!studied.run) return null;
  return nextOf(
    studied.rungs.filter((one) => one.problem.id !== problemId),
    openingOf(studied.rungs),
  );
}

/** The line under a card's title: its technique, and since when a run studies it. */
export function cardNote(studied: Studied, now: number): string {
  const run = studied.run;
  return [studied.card.technique, run && studyingSince(lastAt(run.started_at, now))].filter(Boolean).join(' · ');
}

/**
 * A card's brief cut at its `##` headings, as a lesson is, so each heading is
 * a section of the card's page rather than a heading inside one. Text before
 * the first heading reads under the brief's own title.
 */
export function briefParts(brief: string): { id: string; title: string; text: string }[] {
  return lessonParts(brief).map((part) =>
    part.title === null
      ? { id: 'brief', title: CARD_BRIEF, text: part.text }
      : // prefixed: a brief heading named like the ladder must not take its id
        { id: `brief-${part.anchor}`, title: part.title, text: part.text },
  );
}

/** A card's brief by its five sections, each the markdown under its heading or null. */
export interface CardBrief {
  // text before the first heading reads with the core idea
  coreIdea: string | null;
  mentalModel: string | null;
  decisionAxes: string | null;
  outOfScope: string | null;
  open: string | null;
  // a section the five do not name, in the brief's order, so no authored text is lost
  others: { id: string; title: string; text: string }[];
}

const BRIEF_SECTIONS = {
  [BRIEF_CORE_IDEA]: 'coreIdea',
  [BRIEF_MENTAL_MODEL]: 'mentalModel',
  [BRIEF_DECISION_AXES]: 'decisionAxes',
  [BRIEF_OUT_OF_SCOPE]: 'outOfScope',
  [BRIEF_OPEN]: 'open',
} as const;

export function cardBrief(brief: string): CardBrief {
  const read: CardBrief = { coreIdea: null, mentalModel: null, decisionAxes: null, outOfScope: null, open: null, others: [] };
  const lead: string[] = [];
  for (const part of lessonParts(brief)) {
    const key = part.title === null ? null : BRIEF_SECTIONS[part.title.trim() as keyof typeof BRIEF_SECTIONS];
    if (part.title === null) lead.push(part.text);
    else if (key && read[key] === null) read[key] = part.text;
    else read.others.push({ id: `brief-${part.anchor}`, title: part.title, text: part.text });
  }
  const core = [...lead, read.coreIdea ?? ''].filter(Boolean).join('\n\n');
  read.coreIdea = core || null;
  return read;
}

/** Opens a run on a card, which draws its probes. A refusal is named rather than read as a start. */
export async function startCardRun(client: EngineClient, slug: string): Promise<Outcome<null>> {
  try {
    const { error } = await client.POST('/api/cards/{slug}/runs', { params: { path: { slug } } });
    return error === undefined ? { ok: true, value: null } : { ok: false, refused: described(error) };
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}

/** Where the board's pick opens, which each client maps to a route of its own. */
export type PickTarget =
  | { kind: 'recall'; card: string; template: string }
  | { kind: 'problem'; card: string; problem: string; technique: string }
  | { kind: 'card'; card: string };

interface PickView {
  heading: string;
  title: string;
  note: string;
  target: PickTarget;
}

const PICK_NOTES: Record<number, string> = { 1: PICK_CHECK_OWED, 2: PICK_CHECK_OPEN };

/**
 * The board's pick as both clients show it, above the lists: `api/pick.md`.
 * `name` is the card's name as its row reads it.
 */
export function pickView(pick: BoardPick, name: string = pick.card_title): PickView {
  const card = pick.card_slug;
  const target: PickTarget =
    pick.act === 'recall' && pick.template_slug
      ? { kind: 'recall', card, template: pick.template_slug }
      : pick.act === 'sitting' && pick.problem_id
        ? { kind: 'problem', card, problem: pick.problem_id, technique: pick.technique }
        : { kind: 'card', card };
  // a rung names its card in its own sentence
  const rung = pick.rank === 4 && !pick.probe;
  // a kept card's recall is titled by the card, its note naming the form
  if (pick.rank === 3 && pick.act === 'recall' && pick.template_title)
    return { heading: PICK_HEADING, title: name, note: pickReviewRecall(pick.template_title), target };
  // a kept card's sitting is titled by the problem, its note naming the card
  if (pick.rank === 3)
    return { heading: PICK_HEADING, title: pick.problem_title ?? name, note: pickReviewSitting(name), target };
  const note =
    PICK_NOTES[pick.rank] ??
    (pick.rank === 4
        ? pick.probe
          ? PICK_PROBE
          : pickRung(pick.card_title)
        : PICK_START);
  const title = pick.problem_title ?? pick.template_title ?? pick.card_title;
  return {
    heading: PICK_HEADING,
    title,
    note: title === pick.card_title || rung ? note : `${note} · ${pick.card_title}`,
    target,
  };
}

/**
 * Stores what the pick predicts as the user takes it, before any outcome:
 * `api/predictions.md`. The board opens the act whatever this answers, since
 * a lost prediction costs one data point and a blocked pick costs the session.
 */
export async function takePick(client: EngineClient, pick: BoardPick): Promise<void> {
  try {
    await client.POST('/api/pick', {
      body: { card_slug: pick.card_slug, template_slug: pick.template_slug, problem_id: pick.problem_id },
    });
  } catch {
    // the act still opens
  }
}
