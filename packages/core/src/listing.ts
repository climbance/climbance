import type { components } from './api/schema';
import { OUTSIDE_A_CARD, TECHNIQUE_AFTER } from './problemscreen';
import { techniqueLabel } from './words/pages';

// the problem listing, for every platform: `web-app/pages/problems/listing/`. The
// engine filters, counts, orders and pages it, `api/problems.md`, and the page
// adds what the filter alone says

type Listing = components['schemas']['Listing'];
type Listed = components['schemas']['Listed'];

// the three a problem carries, in the order a solver reads them rather than
// the order they count in
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export interface ListingFilter {
  techniques: string[];
  difficulties: string[];
  statuses: string[];
  search: string;
  page: number;
  // every row names its techniques, not only a solved one's
  every: boolean;
}

export interface ListingView extends Listing {
  filtered: boolean;
  // the one tag the listing is filtered to: a pick from it drills that technique
  drilled: string | null;
}

export const NO_FILTER: ListingFilter = {
  techniques: [],
  difficulties: [],
  statuses: [],
  search: '',
  page: 1,
  every: false,
};

/** Whether any filter narrows the listing. Showing every technique narrows nothing. */
export const isFiltered = (filter: ListingFilter) =>
  filter.techniques.length > 0 ||
  filter.difficulties.length > 0 ||
  filter.statuses.length > 0 ||
  filter.search.trim() !== '';

/** The engine's page of the listing under `filter`. */
export function listingView(listing: Listing, filter: ListingFilter): ListingView {
  return {
    ...listing,
    filtered: isFiltered(filter),
    drilled: filter.techniques.length === 1 ? filter.techniques[0] : null,
  };
}

/** What the engine is asked for under `filter`: the listing's page, and without `page` a random pick. */
export function listingQuery(filter: ListingFilter) {
  return { ...pickQuery(filter), page: filter.page };
}

export function pickQuery(filter: ListingFilter) {
  return {
    technique: filter.techniques,
    difficulty: filter.difficulties,
    status: filter.statuses as ('not-started' | 'attempted' | 'solved')[],
    q: filter.search.trim(),
  };
}

/** A chip pressed: on where it was off, off where it was on. A filter returns the listing to its first page. */
export function toggled(
  filter: ListingFilter,
  kind: 'techniques' | 'difficulties' | 'statuses',
  name: string,
): ListingFilter {
  const now = filter[kind];
  const next = now.includes(name) ? now.filter((one) => one !== name) : [...now, name];
  return { ...filter, [kind]: next, page: 1 };
}

export const searched = (filter: ListingFilter, search: string): ListingFilter => ({ ...filter, search, page: 1 });

/** Every filter cleared, the page reset and the technique switch kept. */
export const cleared = (filter: ListingFilter): ListingFilter => ({ ...NO_FILTER, every: filter.every });

/** The filter as the web's address carries it, so the way back returns to the same list. */
export function listingParams(filter: ListingFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.search.trim()) params.set('q', filter.search.trim());
  for (const one of filter.difficulties) params.append('difficulty', one);
  for (const one of filter.techniques) params.append('technique', one);
  for (const one of filter.statuses) params.append('status', one);
  if (filter.every) params.set('all', '1');
  if (filter.page > 1) params.set('page', String(filter.page));
  return params;
}

export function listingFilter(params: URLSearchParams): ListingFilter {
  return {
    techniques: params.getAll('technique'),
    difficulties: params.getAll('difficulty'),
    statuses: params.getAll('status'),
    search: params.get('q') ?? '',
    page: Math.max(1, Number(params.get('page') ?? 1) || 1),
    every: params.get('all') === '1',
  };
}

export interface ListingRow {
  id: string;
  title: string;
  difficulty: string | null;
  // the record before the difficulty: a solve, or the attempts made
  record: { kind: 'solved' } | { kind: 'attempted'; attempts: number } | null;
  // the techniques by display name, on a solved row or where every row shows them
  note: string | null;
}

/** One listed problem as both clients draw it. `labels` names each technique, from the listing's chips. */
export function listingRow(row: Listed, every: boolean, labels: ReadonlyMap<string, string>): ListingRow {
  const solved = row.solved_count > 0;
  return {
    id: row.problem_id,
    title: row.title,
    difficulty: row.difficulty,
    record: solved ? { kind: 'solved' } : row.attempt_count > 0 ? { kind: 'attempted', attempts: row.attempt_count } : null,
    note:
      (solved || every) && row.techniques.length
        ? row.techniques.map((one) => labels.get(one) ?? one).join(' · ')
        : null,
  };
}

/** A technique's problems as the listing's rows, each technique named by its label once solved. */
export const techniqueProblemRows = (rows: Listed[]): ListingRow[] =>
  rows.map((row) => listingRow(row, false, new Map(row.techniques.map((one) => [one, techniqueLabel(one)]))));

export const techniqueLabels = (listing: Listing) => new Map(listing.tags.map((one) => [one.name, one.label]));

/** The technique menu's label: the filter's name, the one technique picked, or how many are. */
export function techniqueMenuLabel(listing: Listing, picked: readonly string[]): string {
  if (picked.length === 0) return 'Technique';
  if (picked.length === 1) return techniqueLabels(listing).get(picked[0]) ?? picked[0];
  return `${picked.length} techniques`;
}

export const STATUS_LABELS: Record<string, string> = {
  'not-started': 'not started',
  attempted: 'attempted',
  solved: 'solved',
};

export const PROBLEMS_NOTE = `${OUTSIDE_A_CARD} ${TECHNIQUE_AFTER}`;
export const PROBLEMS_NONE = 'No problem is served yet.';
export const PROBLEMS_NONE_MATCH = 'No problem matches these filters.';
export const CLEAR_THE_FILTERS = 'Clear the filters';
export const OPEN_RANDOM_PROBLEM = 'Open a random problem';
export const SHOW_EVERY_TECHNIQUE = 'Show every technique';
export const SEARCH_BY_TITLE = 'Search by title';
export const problemsCount = (n: number) => (n === 1 ? '1 problem' : `${n} problems`);
export const attemptsLabel = (n: number) => (n === 1 ? 'attempt' : 'attempts');
export const listingHeading = (filtered: boolean) => (filtered ? 'Matching your filters' : 'Every problem');
export const pageOf = (page: number, pages: number) => `Page ${page} of ${pages}`;
export const PAGE_PREVIOUS = 'Previous';
export const PAGE_NEXT = 'Next';
