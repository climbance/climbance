import type { components } from './api/schema';
import { duration, sittingBack, type ProblemFrom } from './sitting';
import { BROWSE_PROBLEMS, nextRung } from './words/pages';

// the panel a solve opens in the results, for every platform: `web-app/brand.md`

type Submitted = components['schemas']['Submitted'];

export interface SolvedView {
  heading: string;
  // read in the passed verdict's colour, and the rest of the facts after it
  count: string;
  facts: string;
}

export function solvedView(title: string, made: Pick<Submitted, 'attempt' | 'verification'>): SolvedView {
  const results = made.verification.results ?? [];
  const passed = results.filter((one) => one.outcome === 'passed').length;
  const time = made.attempt.time_to_solve_sec;
  return {
    heading: `${title} is solved`,
    count: `${passed} of ${results.length} cases passed`,
    facts: time != null ? ` · in ${duration(time)}` : '',
  };
}

/** Where a press on the panel leads: the card's next rung, the page the problem
 * came from, or the listing. */
export type SolvedAct = { act: 'rung' | 'back' | 'problems'; label: string };

// the next rung where a card offers one, then the way back; the listing is the
// second way on where the way back is not already the listing
export function solvedActs(rung: string | null, from: ProblemFrom): { next: SolvedAct; other: SolvedAct | null } {
  const back: SolvedAct = { act: 'back', label: sittingBack(from) };
  if (rung !== null) return { next: { act: 'rung', label: nextRung(rung) }, other: back };
  return { next: back, other: from.kind === 'listing' ? null : { act: 'problems', label: BROWSE_PROBLEMS } };
}
