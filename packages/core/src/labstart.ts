import type { components } from './api/schema';
import { LAB } from './words/pages';

export type OfferedScenario = components['schemas']['OfferedScenario'];
export type ListedLab = components['schemas']['ListedLab'];

/** A scenario to start, and the lab last used of those started from it. */
export interface ScenarioRow {
  scenario: OfferedScenario;
  lab: ListedLab | null;
}

export interface LabStart {
  /** The lab last used, or the scenario suggested to a user with no lab. */
  first: { lab: ListedLab } | { scenario: OfferedScenario };
  challenges: ScenarioRow[];
  open: ScenarioRow[];
  earlier: ListedLab[];
}

/** The start screen: `web-app/pages/lab/start.md`. The scenarios come in their
 * order with the open lab last, and the labs with the last used first. */
export function labStart(scenarios: readonly OfferedScenario[], labs: readonly ListedLab[]): LabStart {
  const suggested = labs.length === 0 ? scenarios[0] : null;
  const rows = scenarios
    // the suggestion already offers its scenario
    .filter((scenario) => scenario !== suggested)
    .map((scenario) => ({ scenario, lab: labs.find((lab) => lab.scenario?.id === scenario.id) ?? null }));
  return {
    first: suggested ? { scenario: suggested } : { lab: labs[0] },
    challenges: rows.filter(({ scenario }) => scenario.type === 'challenge'),
    open: rows.filter(({ scenario }) => scenario.type === 'open_lab'),
    earlier: labs.slice(1),
  };
}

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
