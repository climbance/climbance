import type { components } from './api/schema';
import {
  CARD_STEPS,
  checkOpens,
  opensIn,
  recallDue,
  recallOverdue,
  STEP_CHECK_AGAIN,
  STEP_KEPT_LINE,
  STEP_NO_RUNG,
  STEP_PROBE,
  STEP_RECALL_FORMS,
  checkOpen,
  checkOwed,
  stepBy,
  stepMissed,
  stepMissedForms,
  stepOf,
  stepOwed,
  stepRecall,
  stepRungs,
} from './words/pages';

// a started card's step on the way to graduation: `web-app/pages/cards/card/`

type CardStatus = components['schemas']['CardStatus'];

const day = (iso: string) => new Date(iso).toLocaleDateString();

const DAY = 86_400_000;
// past two weeks a count of days reads worse than the date
const COUNTED_DAYS = 14;
const calendarDay = (at: number) => {
  const d = new Date(at);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
};

/** When a check opens, counted in calendar days from now: today, tomorrow, in 5 days, or its date past two weeks. */
export function opensWhen(iso: string, now: number): string {
  const days = calendarDay(Date.parse(iso)) - calendarDay(now);
  return days > COUNTED_DAYS
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : opensIn(days);
}

/** The spaced check a card waits for, or a graduated card's next due recall. */
export function cardNextLine(next: CardStatus['next'], now: number): string | null {
  if (!next) return null;
  const opens = Date.parse(next.opens);
  if (next.kind === 'recall') return now < opens ? recallDue(day(next.opens)) : recallOverdue(day(next.opens));
  if (now < opens) return checkOpens(day(next.opens));
  const owed = next.owed ?? next.opens;
  return now < Date.parse(owed) ? checkOpen(day(owed)) : checkOwed(day(owed));
}

export interface CardStep {
  label: string;
  mark: 'done' | 'current' | 'ahead';
}

export interface CardStepsView {
  steps: CardStep[];
  // the current step's name, and `Check again` on a lapsed card
  current: string;
  // what a screen reader hears for the strip
  spoken: string;
  lapsed: boolean;
  // what moves the card on
  line: string;
}

const LEARN = 0;
const WAIT = 1;
const CHECK = 2;
const KEPT = 3;

function stepAt(status: CardStatus, now: number): number {
  if (status.state === 'acquiring') return LEARN;
  if (status.state === 'graduated') return KEPT;
  if (status.state === 'lapsed') return CHECK;
  const checks = status.checks;
  return checks.length > 0 && checks.every((one) => now < Date.parse(one.opens)) ? WAIT : CHECK;
}

/** The recall the card waits for: the day a check opens, or the forms to recall now. */
function recallPart(status: CardStatus, now: number): string | null {
  const checks = status.checks;
  const open = checks.filter((one) => Date.parse(one.opens) <= now);
  if (open.length === 0) {
    // a form never reviewed has no check until its first recall
    if (checks.length === 0) return status.probe_left ? null : STEP_RECALL_FORMS;
    return checkOpens(opensWhen(checks[0].opens, now));
  }
  const owed = open[0].owed ?? open[0].opens;
  return stepRecall(open.length) + (now < Date.parse(owed) ? stepBy(day(owed)) : stepOwed(day(owed)));
}

function missed(status: CardStatus): string | null {
  const lapses = [...status.lapses].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (lapses.length === 0) return null;
  return lapses.length === 1
    ? stepMissed(lapses[0].title, day(lapses[0].at))
    : stepMissedForms(lapses.length, day(lapses[0].at));
}

function stepLine(status: CardStatus, at: number, now: number): string {
  if (at === LEARN) {
    const ladder = status.ladder;
    return ladder && ladder.required > 0 ? stepRungs(ladder.required_solved, ladder.required) : STEP_NO_RUNG;
  }
  if (at === KEPT) return cardNextLine(status.next, now) ?? STEP_KEPT_LINE;
  const parts = [missed(status), recallPart(status, now), status.probe_left ? STEP_PROBE : null];
  return parts.filter((one) => one !== null).join(' · ');
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A started card's steps, with the current one marked and the line saying what moves the card on. */
export function cardSteps(status: CardStatus, now: number): CardStepsView | null {
  if (status.state === 'not_started') return null;
  const at = stepAt(status, now);
  const lapsed = status.state === 'lapsed';
  const current = lapsed ? STEP_CHECK_AGAIN : CARD_STEPS[at];
  return {
    steps: CARD_STEPS.map((label, n) => ({ label, mark: n < at ? 'done' : n === at ? 'current' : 'ahead' })),
    current,
    spoken: stepOf(at + 1, CARD_STEPS.length, current),
    lapsed,
    line: sentence(stepLine(status, at, now)),
  };
}
