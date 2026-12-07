import { orderedLayers } from './layout';
import { problemsCount } from './listing';
import { leadsToCards } from './words/pages';
import { CARD_GRAPH, drawGroup, type Drawn, type GroupPlan } from './cardroute';

export { CARD_GRAPH };

// the Cards page's graph view: `web-app/pages/cards/cards/graph.md`

export interface GraphCard {
  id: string;
  name: string;
  parents: string[];
}
export interface GraphLink {
  from: string;
  to: string;
}
export interface PlacedCard {
  id: string;
  x: number;
  y: number;
}
export type Point = [number, number];
export interface GraphArrow extends GraphLink {
  points: Point[];
}

export interface CardGraphPlan {
  wide: GroupPlan[];
  narrow: GroupPlan[];
  unlinked: string[];
}

export interface CardGraphLayout {
  narrow: boolean;
  cardW: number;
  cardH: number;
  width: number;
  height: number;
  // in reading order: each group column by column, then the cards with no links
  cards: PlacedCard[];
  arrows: GraphArrow[];
  // the top of the "Cards with no links" heading, when any card has none
  unlinkedTop: number | null;
  // how many of `cards` lead, the rest having no links
  cardsLinked: number;
  crossings: [GraphLink, GraphLink][];
}

const byName = (names: Map<string, string>) => (a: string, b: string) => {
  const x = names.get(a)!;
  const y = names.get(b)!;
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
};

/** Each link once, between listed cards, from the card built on to the card building on it. */
export function graphLinks(cards: GraphCard[]): GraphLink[] {
  const listed = new Set(cards.map((card) => card.id));
  const seen = new Set<string>();
  const out: GraphLink[] = [];
  for (const card of cards) {
    for (const from of card.parents) {
      const key = `${from}>${card.id}`;
      if (from === card.id || !listed.has(from) || seen.has(key)) continue;
      seen.add(key);
      out.push({ from, to: card.id });
    }
  }
  return out;
}

/** The card, every card it builds on and every card building on it, each through any chain. */
export function pointedCards(links: GraphLink[], id: string): Set<string> {
  const out = new Set([id]);
  const walk = (at: string, up: boolean) => {
    for (const link of links) {
      const next = up ? (link.to === at ? link.from : null) : link.from === at ? link.to : null;
      if (next && !out.has(next)) {
        out.add(next);
        walk(next, up);
      }
    }
  };
  walk(id, true);
  walk(id, false);
  return out;
}

/** The pointed card's counts: its problems, and the cards building on it directly when any do. */
export function pointedCounts(problems: number | null, links: GraphLink[], id: string): string {
  const leads = links.filter((link) => link.from === id).length;
  return [problems != null && problemsCount(problems), leads > 0 && leadsToCards(leads)].filter(Boolean).join(' · ');
}

// the longest chain of cards each card builds on
function depths(ids: string[], links: GraphLink[]): Map<string, number> {
  const depth = new Map<string, number>();
  const parents = new Map(ids.map((id) => [id, links.filter((l) => l.to === id).map((l) => l.from)]));
  const visit = (id: string, path: Set<string>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (path.has(id)) return 0; // a cycle the seed refuses; read it as a root
    path.add(id);
    const d = Math.max(-1, ...parents.get(id)!.map((p) => visit(p, path))) + 1;
    path.delete(id);
    depth.set(id, d);
    return d;
  };
  ids.forEach((id) => visit(id, new Set()));
  return depth;
}

function groupsOf(ids: string[], links: GraphLink[], order: (a: string, b: string) => number): string[][] {
  const near = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const { from, to } of links) {
    near.get(from)!.add(to);
    near.get(to)!.add(from);
  }
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const id of [...ids].sort(order)) {
    if (seen.has(id) || !near.get(id)!.size) continue;
    const group = [id];
    seen.add(id);
    for (let i = 0; i < group.length; i++) {
      for (const next of near.get(group[i])!) {
        if (!seen.has(next)) {
          seen.add(next);
          group.push(next);
        }
      }
    }
    groups.push(group.sort(order));
  }
  // the largest first, so it takes the left of the page
  return groups.sort((a, b) => b.length - a.length || order(a[0], b[0]));
}

const NARROW_W = 147;

function score(drawn: Drawn): number[] {
  return [drawn.hits, drawn.crossings.length, drawn.upward, drawn.length];
}
function better(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 0.5) return a[i] < b[i];
  }
  return false;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((one, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [one, ...rest]),
  );
}

// Every order of the first column's runs of linked cards, each later column
// sorted by the mean place of the cards it builds on. The single moves alone
// stop where two runs must change places together.
function firstColumnStarts(order: string[][], links: GraphLink[]): string[][][] {
  const runs: string[][] = [];
  for (const id of order[0]) {
    const last = runs[runs.length - 1];
    if (last && links.some((l) => l.from === last[last.length - 1] && l.to === id)) last.push(id);
    else runs.push([id]);
  }
  if (runs.length > 6) return [];
  return permutations(runs).map((perm) => {
    const place = new Map(perm.flat().map((id, i) => [id, i]));
    const out = [perm.flat()];
    for (const col of order.slice(1)) {
      const mean = (id: string) => {
        const ps = links.filter((l) => l.to === id && place.has(l.from)).map((l) => place.get(l.from)!);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : Infinity;
      };
      const sorted = col.map((id, i) => ({ id, i, m: mean(id) })).sort((a, b) => a.m - b.m || a.i - b.i);
      sorted.forEach((one, i) => place.set(one.id, perm.flat().length + i));
      out.push(sorted.map((one) => one.id));
    }
    return out;
  });
}

// Rows by barycentre, then single moves and side flips while any lowers
// (card hits, crossings, links up a column, wire length). Deterministic: ties keep the order held.
function planGroup(ids: string[], links: GraphLink[], colOf: Map<string, number>, cardW: number): GroupPlan {
  const inGroup = new Set(ids);
  const own = links.filter((l) => inGroup.has(l.from));
  const columns = Math.max(...ids.map((id) => colOf.get(id)!)) + 1;
  const order = orderedLayers(ids, new Map(ids.map((id) => [id, colOf.get(id)!])), own);
  while (order.length < columns) order.push([]);
  const skips = own.filter((l) => colOf.get(l.to)! - colOf.get(l.from)! > 1).map((l) => `${l.from}>${l.to}`);
  let plan: GroupPlan = { ids, links: own, colOf, order, below: new Set() };
  let best = score(drawGroup(plan, cardW));
  for (const start of firstColumnStarts(order, own)) {
    const next = { ...plan, order: start };
    const s = score(drawGroup(next, cardW));
    if (better(s, best)) {
      plan = next;
      best = s;
    }
  }
  for (let round = 0; round < 16; round++) {
    let moved = false;
    for (let c = 0; c < plan.order.length; c++) {
      const n = plan.order[c].length;
      // a run of cards moved together, so a linked pair in one column stays adjacent
      for (let size = 1; size < n; size++) {
        for (let i = 0; i + size <= n; i++) {
          for (let j = 0; j + size <= n; j++) {
            if (i === j) continue;
            const col = [...plan.order[c]];
            col.splice(j, 0, ...col.splice(i, size));
            const next = { ...plan, order: plan.order.map((one, k) => (k === c ? col : one)) };
            const s = score(drawGroup(next, cardW));
            if (better(s, best)) {
              plan = next;
              best = s;
              moved = true;
            }
          }
        }
      }
    }
    for (const key of skips) {
      const below = new Set(plan.below);
      if (below.has(key)) below.delete(key);
      else below.add(key);
      const next = { ...plan, below };
      const s = score(drawGroup(next, cardW));
      if (better(s, best)) {
        plan = next;
        best = s;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return plan;
}

/** The order of every group at both widths: the costly part, independent of the page's width. */
export function planCardGraph(cards: GraphCard[]): CardGraphPlan {
  const names = new Map(cards.map((card) => [card.id, card.name]));
  const order = byName(names);
  const ids = cards.map((card) => card.id).sort(order);
  const links = graphLinks(cards).sort((a, b) => order(a.from, b.from) || order(a.to, b.to));
  const groups = groupsOf(ids, links, order);
  const depth = depths(ids, links);
  const linked = new Set(groups.flat());
  const builtOn = new Set(links.map((l) => l.from));
  // the phone's two columns: cards others build on, then the cards building on them
  const side = new Map(ids.map((id) => [id, builtOn.has(id) ? 0 : 1]));
  return {
    wide: groups.map((group) => planGroup(group, links, depth, CARD_GRAPH.w)),
    narrow: groups.map((group) => planGroup(group, links, side, NARROW_W)),
    unlinked: ids.filter((id) => !linked.has(id)),
  };
}

function shifted(drawn: Drawn, dx: number, dy: number) {
  return {
    cards: drawn.cards.map((c) => ({ ...c, x: c.x + dx, y: c.y + dy })),
    arrows: drawn.arrows.map((a) => ({ ...a, points: a.points.map(([x, y]) => [x + dx, y + dy] as Point) })),
  };
}

/** Every card and arrow placed at `width`: the wide layout when its largest group fits, else the phone's. */
export function cardGraphLayout(plan: CardGraphPlan, width: number): CardGraphLayout {
  const { w, h, colGap, blockGap, groupGap, headingGap, headingH, gridGap, rowGap } = CARD_GRAPH;
  const wide = plan.wide.map((group) => drawGroup(group, w));
  const narrow = !!wide.length && Math.max(...wide.map((d) => d.width)) > width;
  const cardW = narrow ? Math.max(96, Math.floor((width - colGap) / 2)) : w;
  const drawn = narrow ? plan.narrow.map((group) => drawGroup(group, cardW)) : wide;
  const cards: PlacedCard[] = [];
  const arrows: GraphArrow[] = [];
  let right = 0;
  let bottom = 0;
  const put = (one: Drawn, x: number, y: number) => {
    const moved = shifted(one, x, y);
    cards.push(...moved.cards);
    arrows.push(...moved.arrows);
    right = Math.max(right, x + one.width);
    bottom = Math.max(bottom, y + one.height);
  };
  if (drawn.length) {
    const [first, ...rest] = drawn;
    put(first, 0, 0);
    const restW = Math.max(0, ...rest.map((d) => d.width));
    // the smaller groups beside the largest when both blocks fit, else under it
    const beside = !narrow && rest.length > 0 && first.width + blockGap + restW <= width;
    let x = beside ? first.width + blockGap : 0;
    let y = beside ? 0 : first.height + groupGap;
    for (const one of rest) {
      put(one, x, y);
      y += one.height + groupGap;
    }
  }
  let unlinkedTop: number | null = null;
  if (plan.unlinked.length) {
    unlinkedTop = drawn.length ? bottom + headingGap : 0;
    const perRow = narrow ? 2 : Math.max(1, Math.floor((width + gridGap) / (w + gridGap)));
    const pitch = narrow ? cardW + colGap : w + gridGap;
    plan.unlinked.forEach((id, i) => {
      const x = (i % perRow) * pitch;
      const y = unlinkedTop! + headingH + Math.floor(i / perRow) * (h + rowGap);
      cards.push({ id, x, y });
      right = Math.max(right, x + cardW);
      bottom = Math.max(bottom, y + h);
    });
  }
  return {
    narrow,
    cardW,
    cardH: h,
    width: right,
    height: bottom,
    cards,
    arrows,
    unlinkedTop,
    cardsLinked: cards.length - plan.unlinked.length,
    crossings: drawn.flatMap((d) => d.crossings),
  };
}
