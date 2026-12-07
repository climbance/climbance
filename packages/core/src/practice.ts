import { lastAt } from './account';
import { cardNextLine, cardSteps, type CardStepsView } from './cardsteps';
import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import { lessonParts } from './lessontext';
import { passed, type Board as Learner } from './schedule';
import type { Outcome } from './sittingrun';
import {
  CARD_BRIEF,
  CARD_LOCKED,
  CARD_MET,
  CARD_NOT_STARTED,
  CARD_OPTIONAL,
  CARD_FORMS,
  CARD_TRIGGER,
  cardsDepth,
  cardsOffered,
  cardWaits,
  FORM_NO_CASES,
  NEVER_RECALLED,
  FORM_UNCHECKED,
  NO_DIFFICULTY,
  PICK_CHECK_OPEN,
  PICK_CHECK_OWED,
  PICK_HEADING,
  PICK_PROBE,
  PICK_REVIEW_RECALL,
  PICK_REVIEW_SITTING,
  pickRung,
  PICK_START,
  ABILITY,
  abilityReading,
  FALSE_ALARMS,
  FLAWS_FOUND,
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

type TechniqueRow = components['schemas']['TechniqueRow'];
type BoardReading = components['schemas']['Board'];
type ListedCard = components['schemas']['ListedCard'];
type Progress = components['schemas']['Progress'];
type BoardPick = components['schemas']['BoardPick'];
type Recalled = components['schemas']['Recalled'];
type Picked = components['schemas']['Picked'];
type Template = components['schemas']['Template'];

export interface Stat {
  label: string;
  value: string | number;
}

export function share(solved: number, attempts: number): string {
  return attempts === 0 ? '—' : `${solved}/${attempts}`;
}

/** A technique's knowledge reading: its questions passed, answered and held. */
export interface Knowledge {
  passed: number;
  answered: number;
  total: number;
}

/**
 * The questions of every subtopic naming the technique or a code narrower than
 * it, in every module the learner holds: `api/mastery.md`. Null where no such
 * subtopic holds a question.
 */
export function techniqueKnowledge(
  learner: Learner,
  row: Pick<TechniqueRow, 'technique' | 'narrower'>,
): Knowledge | null {
  const codes = new Set([row.technique, ...(row.narrower ?? [])]);
  const subs = new Set<string>();
  for (const course of learner.courses)
    for (const topic of course.topics)
      for (const [sub, named] of Object.entries(topic.subTechniques))
        if (named.some((code) => codes.has(code))) subs.add(`${course.slug}/${topic.slug}/${sub}`);
  const questions = learner.questions().filter((q) => subs.has(`${q.course}/${q.topic}/${q.sub}`));
  if (questions.length === 0) return null;
  return {
    passed: questions.filter((q) => passed(learner.attempts(q))).length,
    answered: questions.filter((q) => learner.attempts(q).length > 0).length,
    total: questions.length,
  };
}

/**
 * A technique's counts, each beside its word. A row with no attempt reads as
 * `never` only while nothing else reads, since a row practised through its
 * questions or judgements is listed as practised. The ability follows once a
 * sitting counted toward it, and the knowledge reading where a subtopic holds
 * questions.
 */
export function techniqueStats(
  row: Pick<TechniqueRow, 'attempt_count' | 'solved_count' | 'last_attempt_at'> &
    Partial<Pick<TechniqueRow, 'ability' | 'judged'>>,
  now: number,
  knowledge: Knowledge | null = null,
): Stat[] {
  const known = [
    ...(knowledge ? [{ label: 'known', value: `${knowledge.passed}/${knowledge.total}` }] : []),
    ...judgedStats(row.judged ?? null),
  ];
  if (row.attempt_count === 0) return known.length > 0 ? known : [{ label: 'attempted', value: 'never' }];
  return [
    { label: row.attempt_count === 1 ? 'attempt' : 'attempts', value: row.attempt_count },
    { label: 'solved', value: share(row.solved_count, row.attempt_count) },
    { label: '', value: lastAt(row.last_attempt_at, now) },
    ...(row.ability ? [{ label: ABILITY, value: abilityReading(row.ability.rating, row.ability.deviation) }] : []),
    ...known,
  ];
}

/**
 * The judgement rates, beside mastery and counted in none of its parts:
 * `api/short-exercises.md`. Each reads only once an item of its kind was answered.
 */
export function judgedStats(judged: TechniqueRow['judged'] | null): Stat[] {
  if (!judged) return [];
  return [
    ...(judged.flawed > 0 ? [{ label: FLAWS_FOUND, value: `${judged.flaws_found}/${judged.flawed}` }] : []),
    ...(judged.clean > 0 ? [{ label: FALSE_ALARMS, value: `${judged.false_alarms}/${judged.clean}` }] : []),
  ];
}

/** A technique's ability as a card's row reads it, or null while it has no game: `api/mastery.md`. */
export function abilityLine(ability: ListedCard['ability']): string | null {
  return ability ? `Ability ${abilityReading(ability.rating, ability.deviation)}` : null;
}

export interface BoardView {
  untouched: TechniqueRow[];
  practised: TechniqueRow[];
  // the attempts no row holds, or null where every attempt has a row
  foot: string | null;
}

/**
 * The board's two groups. A technique whose questions the user answered, or
 * whose solutions the user judged, is practised, though no sitting reached it.
 */
export function boardView(
  board: Pick<BoardReading, 'rows' | 'ungrouped' | 'excluded'>,
  knowledge: (row: TechniqueRow) => Knowledge | null = () => null,
): BoardView {
  const foot = [
    board.ungrouped > 0 && `${board.ungrouped} ${board.ungrouped === 1 ? 'attempt' : 'attempts'} grouped nowhere`,
    board.excluded > 0 && `${board.excluded} on a defective problem`,
  ].filter(Boolean);
  return {
    untouched: board.rows.filter((row) => !touched(row, knowledge)),
    practised: board.rows.filter((row) => touched(row, knowledge)),
    foot: foot.length > 0 ? foot.join(' · ') : null,
  };
}

function touched(row: TechniqueRow, knowledge: (row: TechniqueRow) => Knowledge | null): boolean {
  const judged = row.judged ? row.judged.flawed + row.judged.clean : 0;
  return row.attempt_count > 0 || (knowledge(row)?.answered ?? 0) > 0 || judged > 0;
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

/** The cards at one depth of the card graph, as the cards list heads them. */
export interface DepthSection {
  depth: number;
  title: string;
  cards: ListedCard[];
}

/** The cards by depth, the roots first, each depth in the API's order. */
export function depthSections(cards: ListedCard[]): DepthSection[] {
  const depths = [...new Set(cards.map((card) => card.depth))].sort((a, b) => a - b);
  return depths.map((depth) => ({
    depth,
    title: cardsDepth(depth),
    cards: cards.filter((card) => card.depth === depth),
  }));
}

/** An edge of the card graph: `from` is required by `to`. One per pair of cards. */
export interface CardEdge {
  from: string;
  to: string;
}

/** Every edge among `cards`, in their order; a requirement on a card not listed draws none. */
export function cardEdges(cards: Pick<ListedCard, 'slug' | 'requires'>[]): CardEdge[] {
  const listed = new Set(cards.map((card) => card.slug));
  const seen = new Set<string>();
  const out: CardEdge[] = [];
  for (const card of cards) {
    for (const one of card.requires) {
      const key = `${one}>${card.slug}`;
      if (listed.has(one) && !seen.has(key)) {
        seen.add(key);
        out.push({ from: one, to: card.slug });
      }
    }
  }
  return out;
}

/** The phone's line naming a card's required cards, a tick on each met. Null on a root. */
export function cardNeeds(
  card: Pick<ListedCard, 'requires'>,
  cards: Pick<ListedCard, 'slug' | 'title' | 'met'>[],
): string | null {
  const bySlug = new Map(cards.map((one) => [one.slug, one]));
  const required = [...new Set(card.requires)];
  if (required.length === 0) return null;
  const named = required.map((slug) => {
    const one = bySlug.get(slug);
    return one ? `${one.title}${one.met ? ' ✓' : ''}` : slug;
  });
  return `needs ${named.join(', ')}`;
}

/** Markdown with its marks dropped, for a preview too short to render it. */
export function plain(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface RecallMark {
  title: string;
  mark: '-' | '·' | '✗' | '◐' | '✓';
  reading: string;
  // the verdict colour a mark reads in, or null for grey
  tone: 'passed' | 'wrong' | null;
}

/** A recall mark in words, as its hover and its spoken label name it. */
export const recallMarkLabel = (one: Pick<RecallMark, 'title' | 'reading'>) => `${one.title}: ${one.reading}`;

const MARKS: Record<ListedCard['status']['recall'][number]['reading'], Omit<RecallMark, 'title'>> = {
  read: { mark: '-', reading: 'read, not recalled', tone: null },
  never: { mark: '·', reading: 'never recalled', tone: null },
  failed: { mark: '✗', reading: 'failed', tone: 'wrong' },
  hinted: { mark: '◐', reading: 'passed with hints', tone: null },
  clean: { mark: '✓', reading: 'recalled clean', tone: 'passed' },
};

/** One mark per template, in the card's order: the last recall of each form. */
export function recallMarks(card: ListedCard): RecallMark[] {
  return card.status.recall.map((one) => ({ title: one.title, ...MARKS[one.reading] }));
}

const day = (iso: string) => new Date(iso).toLocaleDateString();

/** A started card's line: its card step, when it began, the ladder, and the forms no rung covers. */
export function cardStateLine(status: ListedCard['status'], ladder: Progress, now: number): string {
  const started = status.started_at ? day(status.started_at) : '';
  const gaps =
    ladder.gaps === 0 ? '' : ` · ${ladder.gaps === 1 ? '1 form uncovered' : `${ladder.gaps} forms uncovered`}`;
  return `${cardSteps(status, now)?.current ?? status.state} · started ${started} · ladder ${ladder.solved}/${ladder.rungs}, required ${ladder.required_solved}/${ladder.required}${gaps}`;
}

export interface CardRowView {
  title: string;
  // the card's technique where no heading above the row names it
  technique: string | null;
  // at the row's right: locked, met, when a started card was last active, or
  // not started
  aside: string;
  // a locked card's line, in the trigger's place: the required cards not met
  waits: string | null;
  // a started card reads its progress; any other reads the trigger it is picked by
  state: string | null;
  // the spaced check the card waits for, or its next due recall
  next: string | null;
  // a started card's steps, which the row draws as a strip
  steps: CardStepsView | null;
  // a started card's technique's ability, once a sitting counted toward it
  ability: string | null;
  trigger: string | null;
  progress: { solved: number; rungs: number } | null;
  // empty until one of the card's forms was recalled
  recall: RecallMark[];
}

/** A card's row under `heading`, the technique its panel names, if any. */
export function cardRow(card: ListedCard, heading: string | null, now: number): CardRowView {
  const { status } = card;
  const started = Boolean(status.started_at);
  // the server builds a ladder only for a started card
  const ladder = status.ladder;
  const waiting = card.waiting ?? [];
  const locked = waiting.length > 0;
  return {
    title: card.title,
    technique: card.technique === heading ? null : card.technique,
    aside: locked ? CARD_LOCKED : card.met ? CARD_MET : started ? lastAt(status.last_at, now) : CARD_NOT_STARTED,
    waits: locked ? cardWaits(waiting.map((one) => one.title)) : null,
    state: ladder ? cardStateLine(status, ladder, now) : null,
    next: cardNextLine(status.next, now),
    steps: cardSteps(status, now),
    ability: started ? abilityLine(card.ability) : null,
    trigger: started || locked ? null : plain(card.trigger),
    progress: ladder ? { solved: ladder.solved, rungs: ladder.rungs } : null,
    // the server sends marks only once a form was recalled: `cards/cards/cards.md`
    recall: recallMarks(card),
  };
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
export interface TemplateView {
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
export interface ProblemFacts<C> {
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

export interface RungRow {
  problemId: string;
  title: string;
  difficulty: string | null;
  // the templates the rung covers, by title, or null where it covers none
  covers: string | null;
  // the same templates, named alone, for a table's Covers column
  covered: string;
  need: 'required' | 'optional';
  // whether the rung is solved since the run began, or null where no run is open
  solved: boolean | null;
}

export interface LadderView {
  // the rungs, beside the section's heading
  count: number;
  // how many are solved, where a run is open
  aside: string | null;
  rows: RungRow[];
  // a core template no problem covers yet: `content-repo/cards.md`
  gaps: string[];
}

/** A card's ladder: each rung, what it covers, and the gaps. Progress reads once a run is open. */
export function ladderView(studied: Studied): LadderView {
  const titles = new Map(studied.card.templates.map((one) => [one.id, one.title]));
  const solved = studied.rungs.filter((one) => one.solved).length;
  const n = studied.rungs.length;
  return {
    count: n,
    aside: studied.run ? `${solved} of ${n} solved` : null,
    rows: studied.rungs.map((rung) => ({
      problemId: rung.problem.id,
      title: rung.problem.title,
      difficulty: rung.problem.difficulty ?? null,
      covers: rung.templates.length ? `covers ${rung.templates.map((id) => titles.get(id) ?? id).join(', ')}` : null,
      covered: rung.templates.map((id) => titles.get(id) ?? id).join(', '),
      need: rung.required ? 'required' : 'optional',
      solved: studied.run ? rung.solved : null,
    })),
    gaps: studied.gaps.map((gap) => `No problem covers ${gap.title} yet.`),
  };
}

export const LADDER_TITLE = 'Ladder';
export const LADDER_GAP = 'gap';
export const PROBES_TITLE = 'Probes';
export const PROBES_ASIDE = 'drawn at the start, never from the ladder';
export const probeState = (attempted: boolean) => (attempted ? 'attempted' : 'not attempted');

// says what starting gives before the rule that solves count from it
export const RUN_START_NOTE =
  "Starting gives you this card's ladder to solve, and a few probes testing the form on problems it was not studied on. Solves count from the moment you start.";
export const runStartLabel = (starting: boolean) => (starting ? 'Starting…' : 'Start studying this card');
export const runStartRefused = (error: string) => `The card did not start: ${error}`;

/** What a run has reached on a card: the rungs solved, the forms recalled, the probes drawn and the rung next. */
export interface CardProgress {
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

/** Reads the card again once a sitting from it ends, so the solve just made counts. */
export async function nextRungAfter(
  client: EngineClient,
  slug: string,
  problemId: string,
): Promise<{ problemId: string; title: string } | null> {
  const { data } = await client.GET('/api/cards/{slug}', { params: { path: { slug } } });
  return data ? rungAfter(data, problemId) : null;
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

/** A card's sections, as both clients' section bars name them. Probes read only once a run drew some. */
export function cardSections(
  studied: (Pick<Studied, 'probes'> & { card: Pick<Studied['card'], 'brief'> }) | null | undefined,
): { id: string; label: string }[] {
  if (!studied) return [];
  return [
    { id: 'trigger', label: CARD_TRIGGER },
    ...briefParts(studied.card.brief).map((part) => ({ id: part.id, label: part.title })),
    { id: 'ladder', label: LADDER_TITLE },
    ...(studied.probes.length > 0 ? [{ id: 'probes', label: PROBES_TITLE }] : []),
    { id: 'templates', label: CARD_FORMS },
  ];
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

export interface PickView {
  heading: string;
  title: string;
  note: string;
  target: PickTarget;
}

const PICK_NOTES: Record<number, string> = { 1: PICK_CHECK_OWED, 2: PICK_CHECK_OPEN };

/** The board's pick as both clients show it, above the lists: `api/pick.md`. */
export function pickView(pick: BoardPick): PickView {
  const card = pick.card_slug;
  const target: PickTarget =
    pick.act === 'recall' && pick.template_slug
      ? { kind: 'recall', card, template: pick.template_slug }
      : pick.act === 'sitting' && pick.problem_id
        ? { kind: 'problem', card, problem: pick.problem_id, technique: pick.technique }
        : { kind: 'card', card };
  // a rung names its card in its own sentence
  const rung = pick.rank === 4 && !pick.probe;
  const note =
    PICK_NOTES[pick.rank] ??
    (pick.rank === 3
      ? pick.act === 'sitting'
        ? PICK_REVIEW_SITTING
        : PICK_REVIEW_RECALL
      : pick.rank === 4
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

/** The offers listed under the pick, each as the pick itself reads: `api/pick.md`. */
export function offerViews(board: Pick<BoardReading, 'offers'>): PickView[] {
  return board.offers.map(pickView);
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
