import type { components } from './api/schema';
import { duration } from './sitting';
import { BROWSE_PROBLEMS, nextRung } from './words/pages';

// the panel a solve opens in the results, for every platform: `web-app/brand.md`

type Submitted = components['schemas']['Submitted'];

export interface SolvedView {
  // the time to solve where the timer ran, so the problem's name moves to a line
  // of its own that a long title cannot wrap
  heading: string;
  name: string;
  // read in the passed verdict's colour
  count: string;
}

export function solvedView(title: string, made: Pick<Submitted, 'attempt' | 'verification'>): SolvedView {
  const results = made.verification.results ?? [];
  const passed = results.filter((one) => one.outcome === 'passed').length;
  const time = made.attempt.time_to_solve_sec;
  return {
    heading: time != null ? `Solved in ${duration(time)}` : 'Solved',
    name: title,
    count: `${passed} of ${results.length} cases passed`,
  };
}

/** Where a press on the panel leads: the card's next rung, or the listing. */
export type SolvedAct = { act: 'rung' | 'problems'; label: string };

// the next rung where a card offers one, then the listing. The way back is
// left out: the toolbar holds it
export function solvedActs(rung: string | null): { next: SolvedAct; other: SolvedAct | null } {
  const problems: SolvedAct = { act: 'problems', label: BROWSE_PROBLEMS };
  return rung !== null ? { next: { act: 'rung', label: nextRung(rung) }, other: problems } : { next: problems, other: null };
}
