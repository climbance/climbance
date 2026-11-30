import type { components } from './api/schema';

// the problem listing, for every platform: `web-app/pages/problems/listing/`. The
// engine filters, counts and pages it, `api/problems.md`, and the page adds
// what the filter alone says

type Listing = components['schemas']['Listing'];

// the three a problem carries, in the order a solver reads them rather than
// the order they count in
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export interface ListingFilter {
  techniques: string[];
  difficulties: string[];
  page: number;
}

export interface ListingView extends Listing {
  filtered: boolean;
  // the one tag the listing is filtered to: a pick from it drills that technique
  drilled: string | null;
}

/** The engine's page of the listing under `filter`. */
export function listingView(listing: Listing, filter: ListingFilter): ListingView {
  return {
    ...listing,
    filtered: filter.techniques.length > 0 || filter.difficulties.length > 0,
    drilled: filter.techniques.length === 1 ? filter.techniques[0] : null,
  };
}

/** What the engine is asked for under `filter`. */
export function listingQuery(filter: ListingFilter): { technique: string[]; difficulty: string[]; page: number } {
  return { technique: filter.techniques, difficulty: filter.difficulties, page: filter.page };
}

/** A chip pressed: on where it was off, off where it was on. A filter returns the listing to its first page. */
export function toggled(filter: ListingFilter, kind: 'techniques' | 'difficulties', name: string): ListingFilter {
  const now = filter[kind];
  const next = now.includes(name) ? now.filter((one) => one !== name) : [...now, name];
  return { ...filter, [kind]: next, page: 1 };
}

export const NO_FILTER: ListingFilter = { techniques: [], difficulties: [], page: 1 };

export const PROBLEMS_TITLE = 'Problems';
export const PROBLEMS_NOTE =
  'Every problem the engine has written. A difficulty and a tag narrow the list, and a problem shows where it matches both.';
export const PROBLEMS_NONE = 'No problem is served yet.';
export const PROBLEMS_NONE_MATCH = 'No problem carries a tag you picked at the difficulty you asked for.';
export const listingHeading = (filtered: boolean) => (filtered ? 'Matching your filters' : 'Every problem');
export function clearFilters(filter: ListingFilter): string {
  const n = filter.techniques.length + filter.difficulties.length;
  return n === 1 ? 'Clear the filter' : `Clear all ${n} filters`;
}
export const pageOf = (page: number, pages: number) => `Page ${page} of ${pages}`;
export const PAGE_PREVIOUS = 'Previous';
export const PAGE_NEXT = 'Next';
