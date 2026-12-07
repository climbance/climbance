import { describe, expect, it } from 'vitest';

import { graphCardLabel } from './words/pages';

import {
  cardGraphLayout,
  graphLinks,
  planCardGraph,
  pointedCards,
  pointedCounts,
  type CardGraphLayout,
  type GraphCard,
} from './cardgraph';

// the shape of the seeded card graph: four linked groups and seven cards with no links
const LINKS: [string, string[]][] = [
  ['dp-linear', []],
  ['dp-framing', ['dp-linear']],
  ['mono-stack', ['dp-linear']],
  ['dp-bitmask', ['dp-framing']],
  ['dp-digit', ['dp-framing']],
  ['dp-knapsack', ['dp-framing']],
  ['dp-interval', ['dp-framing']],
  ['dp-sequence', ['dp-framing']],
  ['dp-tree', ['dp-framing', 'bfs']],
  ['bfs', []],
  ['dfs', []],
  ['bellman-ford', ['bfs']],
  ['topo-sort', ['bfs', 'dfs']],
  ['sorting', []],
  ['backtracking', ['sorting']],
  ['greedy', ['sorting']],
  ['union-find', ['sorting']],
  ['heap', []],
  ['dijkstra', ['heap']],
  ['prim', ['heap']],
  ['tree-walk', []],
  ['bst', ['tree-walk']],
  ['binary-search', []],
  ['hashing', []],
  ['linked-list', []],
  ['prefix-sums', []],
  ['sliding-window', []],
  ['stack', []],
  ['two-pointers', []],
];
const CARDS: GraphCard[] = LINKS.map(([id, parents]) => ({ id, name: id.replace(/-/g, ' '), parents }));
const DESKTOP = 1040;
const PHONE = 358;

function cardHits(layout: CardGraphLayout) {
  const hits: string[] = [];
  for (const arrow of layout.arrows) {
    arrow.points.slice(1).forEach(([x2, y2], i) => {
      const [x1, y1] = arrow.points[i];
      for (const card of layout.cards) {
        const inX = Math.max(x1, x2) > card.x + 0.5 && Math.min(x1, x2) < card.x + layout.cardW - 0.5;
        const inY = Math.max(y1, y2) > card.y + 0.5 && Math.min(y1, y2) < card.y + layout.cardH - 0.5;
        if (inX && inY) hits.push(`${arrow.from}>${arrow.to} over ${card.id}`);
      }
    });
  }
  return hits;
}

describe('the card graph layout', () => {
  const plan = planCardGraph(CARDS);

  it.each([DESKTOP, PHONE])('runs no arrow over a card at %ipx', (width) => {
    /** An arrow passing behind a card reads as a link to it. */
    expect(cardHits(cardGraphLayout(plan, width))).toEqual([]);
  });

  it.each([DESKTOP, PHONE])('crosses no two arrows for the seeded links at %ipx', (width) => {
    /** The order is searched until no two cards' arrows meet; any left are reported. */
    expect(cardGraphLayout(plan, width).crossings).toEqual([]);
  });

  it('places every card once, in reading order', () => {
    /** Tab walks the cards in this order: each group column by column, then the rest. */
    const layout = cardGraphLayout(plan, DESKTOP);
    expect(layout.cards.map((c) => c.id).sort()).toEqual(CARDS.map((c) => c.id).sort());
    expect(layout.cards.slice(-7).map((c) => c.id)).toEqual(plan.unlinked);
  });

  it('gives the same layout for the same cards in any order', () => {
    /** The layout is a pure function of the cards and the width. */
    const again = cardGraphLayout(planCardGraph([...CARDS].reverse()), DESKTOP);
    expect(again).toEqual(cardGraphLayout(plan, DESKTOP));
  });

  it('puts a card one column right of the longest chain it builds on', () => {
    /** A card's column is its depth, read from the links. */
    const x = new Map(cardGraphLayout(plan, DESKTOP).cards.map((c) => [c.id, c.x]));
    expect(x.get('dp-framing')! - x.get('dp-linear')!).toBe(200);
    expect(x.get('dp-tree')! - x.get('dp-linear')!).toBe(400);
  });

  it('enters a card building on two cards at two points', () => {
    /** Two arrows sharing an entry would read as one. */
    const layout = cardGraphLayout(plan, DESKTOP);
    const ends = layout.arrows.filter((a) => a.to === 'dp-tree').map((a) => a.points.at(-1)!);
    expect(ends).toHaveLength(2);
    expect(ends[0][1]).not.toBe(ends[1][1]);
  });

  it('runs a link skipping a column round the outside of its group', () => {
    /** Through the middle column it would pass between cards that are not its ends. */
    const layout = cardGraphLayout(plan, DESKTOP);
    const middle = layout.cards.filter((c) => c.x === 200 && c.y < 600);
    const skip = layout.arrows.find((a) => a.from === 'bfs' && a.to === 'dp-tree')!;
    const across = skip.points.slice(1).filter(([x, y], i) => y === skip.points[i][1] && x !== skip.points[i][0]);
    const channel = across.find(([x]) => x > 200)!;
    const tops = middle.map((c) => c.y);
    const bottoms = middle.map((c) => c.y + layout.cardH);
    expect(channel[1] < Math.min(...tops) || channel[1] > Math.max(...bottoms)).toBe(true);
  });

  it('sets the smaller groups beside the largest when both fit, else under it', () => {
    /** The largest group takes the left; a narrower page stacks the rest below. */
    const wide = cardGraphLayout(plan, DESKTOP);
    const narrower = cardGraphLayout(plan, 700);
    const sortingAt = (l: CardGraphLayout) => l.cards.find((c) => c.id === 'sorting')!;
    expect(sortingAt(wide).x).toBeGreaterThan(536);
    expect(sortingAt(narrower).x).toBe(0);
    expect(narrower.narrow).toBe(false);
  });

  it('draws two columns at a phone width, the cards built on on the left', () => {
    /** The phone's layout scrolls down, never sideways. */
    const layout = cardGraphLayout(plan, PHONE);
    expect(layout.narrow).toBe(true);
    expect(layout.width).toBeLessThanOrEqual(PHONE);
    const left = layout.cards.filter((c) => c.x === 0 && layout.unlinkedTop !== null && c.y < layout.unlinkedTop);
    expect(left.map((c) => c.id).sort()).toEqual([
      'bfs',
      'dfs',
      'dp-framing',
      'dp-linear',
      'heap',
      'sorting',
      'tree-walk',
    ]);
  });

  it('runs a link between two left-hand cards straight down the column', () => {
    /** The phone has no gap left of its first column to route through. */
    const layout = cardGraphLayout(plan, PHONE);
    const down = layout.arrows.find((a) => a.from === 'dp-linear' && a.to === 'dp-framing')!;
    expect(down.points).toHaveLength(2);
    expect(down.points[0][0]).toBe(down.points[1][0]);
    expect(down.points[0][1]).toBeLessThan(down.points[1][1]);
  });

  it('sets the lower of two left-hand cards level with the first card building on it', () => {
    /** Centred on the cards building on it, the lower card sat far below, under a long arrow. */
    const layout = cardGraphLayout(plan, PHONE);
    const y = new Map(layout.cards.map((c) => [c.id, c.y]));
    const builders = ['dp-bitmask', 'dp-digit', 'dp-knapsack', 'dp-interval', 'dp-sequence', 'dp-tree'];
    expect(y.get('dp-framing')).toBe(Math.min(...builders.map((id) => y.get(id)!)));
  });
});

describe('pointing at a card', () => {
  const links = graphLinks(CARDS);

  it('keeps the cards it builds on and the cards building on it, through any chain', () => {
    /** Every other card and arrow fades. */
    expect([...pointedCards(links, 'dp-framing')].sort()).toEqual([
      'dp-bitmask',
      'dp-digit',
      'dp-framing',
      'dp-interval',
      'dp-knapsack',
      'dp-linear',
      'dp-sequence',
      'dp-tree',
    ]);
    expect([...pointedCards(links, 'dp-tree')].sort()).toEqual(['bfs', 'dp-framing', 'dp-linear', 'dp-tree']);
  });

  it('counts the problems and the cards building on it directly', () => {
    /** The strip's counts: the part on cards is left out when none builds on it. */
    expect(pointedCounts(8, links, 'dp-framing')).toBe('8 problems · leads to 6 cards');
    expect(pointedCounts(1, links, 'dp-tree')).toBe('1 problem');
  });

  it('keeps a card with no links alone', () => {
    /** Pointing at it fades the whole graph but the card. */
    expect([...pointedCards(links, 'hashing')]).toEqual(['hashing']);
  });
});

describe("a graph card's accessible name", () => {
  it('gives the name, the stage, the suggestion and what the card builds on', () => {
    /** The arrows are not announced, so the name carries the links. */
    expect(graphCardLabel('Tree DP', null, false, ['DP: the framing procedure', 'Breadth-first search'])).toBe(
      'Tree DP, builds on DP: the framing procedure and Breadth-first search',
    );
    expect(graphCardLabel('Heap', 'Check again', false, [])).toBe('Heap, stage Check again');
    expect(graphCardLabel('Two pointers', null, true, [])).toBe('Two pointers, suggested');
  });
});
