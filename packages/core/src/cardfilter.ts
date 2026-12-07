import type { components } from './api/schema';
import type { MenuOption } from './contentbank';
import { cardItems } from './overview';
import { TOPIC, TOPIC_ANY, topicPicked } from './words/pages';

// the Cards page's search and topic, for both clients: `web-app/pages/cards/cards/`

type ListedCard = components['schemas']['ListedCard'];
export type CardTopic = components['schemas']['CardTopic'];

/** Each topic's name, in the order Explore more lists them. */
export const CARD_TOPICS: Record<CardTopic, string> = {
  'searching-ordering': 'Searching & ordering',
  'data-structures': 'Data structures',
  'graphs-trees': 'Graphs & trees',
  'dynamic-programming': 'Dynamic programming',
  'sequences-strings': 'Sequences & strings',
  other: 'Other techniques',
};

export interface CardsFilter {
  search: string;
  topic: CardTopic | null;
}

export const NO_CARD_FILTER: CardsFilter = { search: '', topic: null };

const isTopic = (value: string | null): value is CardTopic => value !== null && value in CARD_TOPICS;

/** The filter a URL carries, as `?q=` and `?topic=`. */
export function cardFilterOf(params: URLSearchParams): CardsFilter {
  const topic = params.get('topic');
  return { search: params.get('q') ?? '', topic: isTopic(topic) ? topic : null };
}

/** The URL's parameters for a filter, `view` kept where `params` has one. */
export function cardFilterParams(filter: CardsFilter, params = new URLSearchParams()): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete('q');
  next.delete('topic');
  if (filter.search.trim()) next.set('q', filter.search.trim());
  if (filter.topic) next.set('topic', filter.topic);
  return next;
}

export const cardFiltered = (filter: CardsFilter) => filter.search.trim() !== '' || filter.topic !== null;

export const cardTopic = (card: Pick<ListedCard, 'topic_id'>): CardTopic => card.topic_id ?? 'other';

/** The cards the search finds, in the order given: by name or summary, case-blind. */
function searchedCards<C extends ListedCard>(cards: C[], search: string, now: number): C[] {
  const words = search.trim().toLowerCase();
  if (!words) return cards;
  // the row's name and summary, read over every card so a name is the one shown
  const items = cardItems(cards, now);
  return cards.filter((_, i) => `${items[i].name}\n${items[i].summary}`.toLowerCase().includes(words));
}

/** The cards the filter leaves, in the order given. */
export function matchingCards<C extends ListedCard>(cards: C[], filter: CardsFilter, now: number): C[] {
  return searchedCards(cards, filter.search, now).filter((one) => !filter.topic || cardTopic(one) === filter.topic);
}

/** The topic menu: `any`, then each topic, each counting the cards picking it would leave. */
export function topicOptions(cards: ListedCard[], filter: CardsFilter, now: number): MenuOption[] {
  const searched = searchedCards(cards, filter.search, now);
  return [
    { value: null, label: TOPIC_ANY, count: searched.length, on: filter.topic === null },
    ...(Object.keys(CARD_TOPICS) as CardTopic[]).map((topic) => ({
      value: topic,
      label: CARD_TOPICS[topic],
      count: searched.filter((one) => cardTopic(one) === topic).length,
      on: filter.topic === topic,
    })),
  ];
}

export const topicMenuLabel = (topic: CardTopic | null) => (topic ? topicPicked(CARD_TOPICS[topic]) : TOPIC);
