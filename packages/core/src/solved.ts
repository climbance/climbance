import type { components } from './api/schema';
import { cardSteps } from './cardsteps';
import { duration } from './sitting';
import { BROWSE_PROBLEMS, nextRung } from './words/pages';

// the Solved view under the editor, for every platform: `web-app/brand.md`
// gives its look, `web-app/pages/problems/problem/screen.md` its lines

type Submitted = components['schemas']['Submitted'];
type Studied = components['schemas']['Studied'];
type ListedCard = components['schemas']['ListedCard'];

export const SOLVED_TAB = 'Solved';
export const BACK_TO_THE_CARD = 'Back to the card';
export const openTheCard = (title: string) => `Open the ${title} card`;

export interface SolvedView {
  // the time to solve where the timer ran
  heading: string;
  // what the solve earned: the card's rungs and step, or the card it practises
  earned: string[];
}

// null where the page knows of the solve but holds no submission of it
export function solvedHeading(made: Pick<Submitted, 'attempt'> | null): string {
  const time = made?.attempt.time_to_solve_sec;
  return time != null ? `Solved in ${duration(time)}` : 'Solved';
}

export function solvedView(made: Pick<Submitted, 'attempt'> | null, earned: string[]): SolvedView {
  return { heading: solvedHeading(made), earned };
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * What a rung's solve earned on its card: the rung, the required rungs, and
 * the card's step. `before` is the card as read before the solve, so the
 * line can say the step moved.
 */
export function rungEarned(before: Studied | null, after: Studied, problemId: string, now: number): string[] {
  const rungs = after.rungs;
  const at = rungs.findIndex((one) => one.problem.id === problemId);
  const required = rungs.filter((one) => one.required);
  const solved = required.filter((one) => one.solved).length;
  const lines: string[] = [];
  if (at !== -1) {
    const all = required.length > 0 && solved === required.length;
    lines.push(
      `Rung ${at + 1} of ${rungs.length} done. ` +
        (all
          ? `Every required rung of ${after.card.title} is solved.`
          : `${solved} of ${required.length} required rungs solved.`),
    );
  }
  const step = cardSteps(after.status, now);
  if (!step || step.current === 'Learn') return lines;
  const was = before ? cardSteps(before.status, now)?.current : undefined;
  const verb = was === undefined ? 'is at' : was === step.current ? 'stays at' : 'moves to';
  const check = after.status.checks[0];
  const opens =
    step.current === 'Wait' && check ? ` Its ${was === 'Learn' ? 'first ' : ''}spaced check opens ${day(check.opens)}.` : '';
  lines.push(`The card ${verb} ${step.current}.${opens}`);
  return lines;
}

// a description reads after a colon: lower case unless an acronym leads, and
// its closing stop is the sentence's
const clause = (text: string) => {
  const trimmed = text.trim().replace(/\.$/, '');
  return /^[A-Z](?![A-Z])/.test(trimmed) ? trimmed[0].toLowerCase() + trimmed.slice(1) : trimmed;
};

/** What a solve outside a card earned: the technique named at last, and its card. */
export function boardEarned(
  card: Pick<ListedCard, 'title' | 'description' | 'status'> | null,
  technique: string | null,
): string[] {
  if (!card) return technique ? [`This one practises ${technique}.`] : [];
  const what = card.description ? `${card.title}: ${clause(card.description)}` : card.title;
  const started = card.status.state !== 'not_started';
  return [`This one practises ${what}.`, started ? 'You are studying that card.' : 'You haven’t started that card yet.'];
}

/** Where a press on the panel leads: the card's next rung, the card, or the listing. */
export type SolvedAct = { act: 'rung' | 'card' | 'problems'; label: string };

/**
 * From a card: the next rung, then the way back to the card. Outside a
 * card: the listing, then the card the problem practises.
 */
export function solvedActs(o: { fromCard: boolean; rung: string | null; practises: string | null }): {
  next: SolvedAct;
  other: SolvedAct | null;
} {
  const card: SolvedAct = { act: 'card', label: BACK_TO_THE_CARD };
  if (o.fromCard) return o.rung !== null ? { next: { act: 'rung', label: nextRung(o.rung) }, other: card } : { next: card, other: null };
  const problems: SolvedAct = { act: 'problems', label: BROWSE_PROBLEMS };
  return { next: problems, other: o.practises ? { act: 'card', label: openTheCard(o.practises) } : null };
}
