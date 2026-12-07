import { describe, expect, it } from 'vitest';

import {
  cardFilterOf,
  cardFilterParams,
  matchingCards,
  NO_CARD_FILTER,
  topicMenuLabel,
  topicOptions,
  type components,
} from './index';

type ListedCard = components['schemas']['ListedCard'];

const NOW = Date.parse('2026-11-10T12:00:00Z');

const card = (slug: string, title: string, topic: ListedCard['topic_id'], description: string | null = null) =>
  ({
    slug, technique: slug, module: 'algo', title, description, trigger: 'When sorted.', family: slug,
    requires: [], depth: 0, met: false, in_progress: false, waiting: [], next_step: null, next_step_order: null,
    continue_studying: false, topic_id: topic,
    status: { started_at: null, state: 'not_started', next: null, ladder: null, recall: [], last_at: null,
      checks: [], probe_left: false, lapses: [] },
  }) as ListedCard;

const cards = [
  card('window', 'Sliding window: a run of a list', 'sequences-strings'),
  card('heap', 'Heap: the smallest first', 'data-structures', 'Keep a running minimum.'),
  card('bfs', 'Breadth-first search: layer by layer', 'graphs-trees'),
];
const slugs = (list: ListedCard[]) => list.map((one) => one.slug);

describe('the Cards filter', () => {
  it('finds a card by its name or its summary, case-blind', () => {
    expect(slugs(matchingCards(cards, { search: 'WINDOW', topic: null }, NOW))).toEqual(['window']);
    expect(slugs(matchingCards(cards, { search: 'running min', topic: null }, NOW))).toEqual(['heap']);
  });

  it('keeps the cards of the topic picked, and narrows the search by it', () => {
    expect(slugs(matchingCards(cards, { search: '', topic: 'graphs-trees' }, NOW))).toEqual(['bfs']);
    expect(slugs(matchingCards(cards, { search: 'layer', topic: 'data-structures' }, NOW))).toEqual([]);
  });

  it('counts each topic over the cards the search leaves, any first', () => {
    const options = topicOptions(cards, { search: 'a', topic: 'graphs-trees' }, NOW);
    expect(options[0]).toEqual({ value: null, label: 'any', count: 3, on: false });
    expect(options.find((one) => one.value === 'graphs-trees')).toMatchObject({ count: 1, on: true });
    expect(options.find((one) => one.value === 'other')).toMatchObject({ label: 'Other techniques', count: 0 });
  });

  it('names the topic picked on the menu', () => {
    expect(topicMenuLabel(null)).toBe('Topic');
    expect(topicMenuLabel('graphs-trees')).toBe('Topic: Graphs & trees');
  });

  it('keeps the search and the topic in the URL beside the view, and drops an unknown topic', () => {
    const params = cardFilterParams({ search: ' heap ', topic: 'data-structures' }, new URLSearchParams('view=graph'));
    expect(params.toString()).toBe('view=graph&q=heap&topic=data-structures');
    expect(cardFilterOf(params)).toEqual({ search: 'heap', topic: 'data-structures' });
    expect(cardFilterOf(new URLSearchParams('topic=maths'))).toEqual(NO_CARD_FILTER);
  });
});
