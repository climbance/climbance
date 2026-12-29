import type { components } from './api/schema';
import { LAB, LAB_START, START_HERE } from './words/pages';

export type OfferedScenario = components['schemas']['OfferedScenario'];
export type ListedLab = components['schemas']['ListedLab'];

/** A scenario to start, and the lab last used of those started from it.
 * Finished once a check passed in any of them. */
export interface ScenarioRow {
  scenario: OfferedScenario;
  lab: ListedLab | null;
  finished: boolean;
}

export interface LabStart {
  /** The lab last used, or the scenario suggested to a user with no lab or
   * after a finished one. */
  first: { last: ListedLab } | { next: ScenarioRow; label: string };
  challenges: ScenarioRow[];
  open: ScenarioRow[];
  earlier: ListedLab[];
}

/** The start screen: `web-app/pages/lab/start.md`. The scenarios come in their
 * order with the open lab last, and the labs with the last used first. */
export function labStart(scenarios: readonly OfferedScenario[], labs: readonly ListedLab[]): LabStart {
  const next = labs.length === 0 ? rowOf(scenarios[0], labs) : labs[0].finished ? nextScenario(scenarios, labs, labs[0].scenario?.id) : null;
  const rows = scenarios
    .map((scenario) => rowOf(scenario, labs))
    // the suggestion already offers a scenario with no lab
    .filter(({ scenario, lab }) => lab !== null || scenario !== next?.scenario);
  return {
    first: next ? { next, label: labs.length === 0 ? START_HERE : nextLabel(next) } : { last: labs[0] },
    challenges: rows.filter(({ scenario }) => scenario.type === 'challenge'),
    open: rows.filter(({ scenario }) => scenario.type === 'open_lab'),
    earlier: labs.filter((lab) => lab !== (next ? next.lab : labs[0])),
  };
}

const rowOf = (scenario: OfferedScenario, labs: readonly ListedLab[]): ScenarioRow => {
  const own = labs.filter((lab) => lab.scenario?.id === scenario.id);
  return { scenario, lab: own[0] ?? null, finished: own.some((lab) => lab.finished) };
};

/** What follows a finished challenge: the first unfinished one after it, then
 * an earlier one, then the open lab, which comes last in the order. */
export function nextScenario(scenarios: readonly OfferedScenario[], labs: readonly ListedLab[], after: string | undefined): ScenarioRow {
  const at = scenarios.findIndex(({ id }) => id === after) + 1;
  const rows = [...scenarios.slice(at), ...scenarios.slice(0, at)].map((scenario) => rowOf(scenario, labs));
  const left = rows.find(({ scenario, finished }) => scenario.type === 'challenge' && scenario.id !== after && !finished);
  return left ?? rowOf(scenarios[scenarios.length - 1], labs);
}

export const nextLabel = ({ scenario }: ScenarioRow): string => (scenario.type === 'challenge' ? LAB_START.next : LAB_START.done);

export const labTitle = (about: { title: string } | null | undefined): string => about?.title ?? LAB;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Past a day the date and the time, so two labs used on one day read apart. */
export function usedAgo(at: string, now: number): string {
  const passed = Math.max(0, now - new Date(at).getTime());
  if (passed < MINUTE) return 'just now';
  if (passed < HOUR) return counted(Math.floor(passed / MINUTE), 'minute');
  if (passed < 24 * HOUR) return counted(Math.floor(passed / HOUR), 'hour');
  return new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const counted = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;
