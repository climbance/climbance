import type { GraphArrow, GraphLink, PlacedCard, Point } from './cardgraph';

// how the graph view's arrows run: `web-app/pages/cards/cards/graph.md`

export interface GroupPlan {
  ids: string[];
  links: GraphLink[];
  colOf: Map<string, number>;
  order: string[][];
  // the links skipping a column that go round under the group, not over it
  below: Set<string>;
}

export interface Drawn {
  cards: PlacedCard[];
  arrows: GraphArrow[];
  crossings: [GraphLink, GraphLink][];
  hits: number;
  // links inside one column drawn up it, from the lower card's head
  upward: number;
  length: number;
  width: number;
  height: number;
}

/** The graph view's sizes: every card is one size, and the arrows run in the gaps. */
export const CARD_GRAPH = {
  w: 136,
  h: 64,
  colGap: 64,
  rowGap: 12,
  // the gap a phone's arrow runs down between two cards of one column
  linkedGap: 28,
  channel: 14,
  blockGap: 48,
  groupGap: 32,
  headingGap: 40,
  headingH: 44,
  gridGap: 16,
};
const { h: H, colGap: COL_GAP, rowGap: ROW_GAP, linkedGap: LINKED_GAP, channel: CHANNEL } = CARD_GRAPH;
const LANE_STEP = 12;
const LANE_IN = 12; // room after a card's right edge
const LANE_OUT = 16; // room before the next card, for the arrowhead
const PASSES = 8;

const key = (l: GraphLink) => `${l.from}>${l.to}`;

// the nondecreasing sequence nearest `values`, by pooling adjacent violators
function isotonic(values: number[]): number[] {
  const blocks: { sum: number; n: number }[] = [];
  for (const v of values) {
    blocks.push({ sum: v, n: 1 });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1];
      const a = blocks[blocks.length - 2];
      if (a.sum / a.n <= b.sum / b.n) break;
      blocks.splice(-2, 2, { sum: a.sum + b.sum, n: a.n + b.n });
    }
  }
  return blocks.flatMap((b) => Array<number>(b.n).fill(b.sum / b.n));
}

// Each card's top: towards the mean of the cards it is linked to in other
// columns, keeping its column's order and spacing.
function placeTops(plan: GroupPlan): Map<string, number> {
  const { order, links, colOf } = plan;
  const near = new Map(plan.ids.map((id) => [id, [] as string[]]));
  const linked = new Set<string>();
  for (const l of links) {
    if (colOf.get(l.from) === colOf.get(l.to)) {
      linked.add(key(l));
      linked.add(`${l.to}>${l.from}`);
      continue;
    }
    near.get(l.from)!.push(l.to);
    near.get(l.to)!.push(l.from);
  }
  const top = new Map<string, number>();
  const offsets = order.map((col) => {
    let at = 0;
    return col.map((id, i) => {
      if (i > 0) at += H + (linked.has(`${col[i - 1]}>${id}`) ? LINKED_GAP : ROW_GAP);
      return at;
    });
  });
  order.forEach((col, c) => col.forEach((id, i) => top.set(id, offsets[c][i])));
  for (let pass = 0; pass < PASSES; pass++) {
    const columns = [...order.keys()];
    if (pass % 2) columns.reverse();
    for (const c of columns) {
      const col = order[c];
      const want = col.map((id, i) => {
        const ns = near.get(id)!;
        const at = ns.length ? ns.reduce((sum, n) => sum + top.get(n)!, 0) / ns.length : top.get(id)!;
        return at - offsets[c][i];
      });
      isotonic(want).forEach((z, i) => top.set(col[i], z + offsets[c][i]));
    }
  }
  // the lower card of a link inside one column rises level with its first
  // neighbour, so the arrow down to it is short
  for (const col of order) {
    col.forEach((id, i) => {
      if (i === 0 || !linked.has(`${col[i - 1]}>${id}`) || !near.get(id)!.length) return;
      const first = Math.min(...near.get(id)!.map((n) => top.get(n)!));
      top.set(id, Math.max(top.get(col[i - 1])! + H + LINKED_GAP, Math.min(top.get(id)!, first)));
    });
  }
  const least = Math.min(...top.values());
  for (const [id, y] of top) top.set(id, Math.round(y - least));
  return top;
}

type Segment = [Point, Point];

function segments(points: Point[]): Segment[] {
  return points.slice(1).map((p, i) => [points[i], p]);
}

// axis-aligned segments that cross, touch or run along each other
function meet([a, b]: Segment, [c, d]: Segment): boolean {
  const [x1, x2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y1, y2] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const [x3, x4] = [Math.min(c[0], d[0]), Math.max(c[0], d[0])];
  const [y3, y4] = [Math.min(c[1], d[1]), Math.max(c[1], d[1])];
  return x1 <= x4 && x3 <= x2 && y1 <= y4 && y3 <= y2;
}

function hitsCard([a, b]: Segment, card: PlacedCard, w: number): boolean {
  const [x1, x2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y1, y2] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const left = card.x;
  const top = card.y;
  return (
    Math.max(x1, left) <= Math.min(x2, left + w) &&
    Math.max(y1, top) <= Math.min(y2, top + H) &&
    x2 > left &&
    x1 < left + w &&
    y2 > top &&
    y1 < top + H
  );
}

function tidy(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    const before = out[out.length - 2];
    if (
      before &&
      last &&
      ((before[0] === last[0] && last[0] === p[0]) || (before[1] === last[1] && last[1] === p[1]))
    ) {
      out[out.length - 1] = p;
      continue;
    }
    out.push(p);
  }
  return out;
}

// one vertical line in a gap between columns: a card's trunk, or a skipping link's way down
interface Lane {
  id: string;
  outs: number[];
  ins: number[];
  span: [number, number];
}

function permutations(n: number): number[][] {
  if (n <= 1) return [[...Array(n).keys()]];
  const out: number[][] = [];
  const walk = (left: number[], made: number[]) => {
    if (!left.length) out.push(made);
    left.forEach((v, i) => walk([...left.slice(0, i), ...left.slice(i + 1)], [...made, v]));
  };
  walk([...Array(n).keys()], []);
  return out;
}

function laneXs(n: number, left: number, right: number): number[] {
  const from = left + LANE_IN;
  const to = right - LANE_OUT;
  const step = n > 1 ? Math.min(LANE_STEP, (to - from) / (n - 1)) : 0;
  const start = (from + to) / 2 - (step * (n - 1)) / 2;
  return [...Array(n).keys()].map((i) => Math.round(start + i * step));
}

function laneSegments(lane: Lane, x: number, left: number, right: number): Segment[] {
  return [
    [
      [x, lane.span[0]],
      [x, lane.span[1]],
    ],
    ...lane.outs.map((y): Segment => [
      [left, y],
      [x, y],
    ]),
    ...lane.ins.map((y): Segment => [
      [x, y],
      [right, y],
    ]),
  ];
}

// the lanes of one gap, left to right, in the order whose lines meet least
function orderLanes(lanes: Lane[], left: number, right: number): Map<string, number> {
  const base = [...lanes].sort((a, b) => a.span[0] - b.span[0] || a.span[1] - b.span[1] || (a.id < b.id ? -1 : 1));
  const xs = laneXs(base.length, left, right);
  const tries = base.length <= 6 ? permutations(base.length) : [[...base.keys()]];
  let best = tries[0];
  let least = Infinity;
  for (const perm of tries) {
    const drawn = perm.map((at, i) => laneSegments(base[at], xs[i], left, right));
    let met = 0;
    for (let i = 0; i < drawn.length; i++) {
      for (let j = i + 1; j < drawn.length; j++) {
        if (drawn[i].some((s) => drawn[j].some((t) => meet(s, t)))) met++;
      }
    }
    if (met < least) {
      least = met;
      best = perm;
    }
  }
  return new Map(best.map((at, i) => [base[at].id, xs[i]]));
}

/** One group's cards and arrows at a card width, its box's top left at 0, 0. */
export function drawGroup(plan: GroupPlan, w: number): Drawn {
  const { links, colOf } = plan;
  const top = placeTops(plan);
  const pitch = w + COL_GAP;
  const col = (id: string) => colOf.get(id)!;
  const mid = (id: string) => top.get(id)! + H / 2;
  const across = links.filter((l) => col(l.to) > col(l.from));
  const skips = across.filter((l) => col(l.to) - col(l.from) > 1);

  // where each arrow enters its card's left edge: from above first, from below last
  const rank = (l: GraphLink) =>
    col(l.to) - col(l.from) > 1 ? (plan.below.has(key(l)) ? 1e6 : -1e6) + mid(l.from) : mid(l.from);
  const entry = new Map<string, number>();
  for (const id of plan.ids) {
    const coming = across.filter((l) => l.to === id).sort((a, b) => rank(a) - rank(b) || (a.from < b.from ? -1 : 1));
    coming.forEach((l, i) => entry.set(key(l), top.get(id)! + Math.round((H * (i + 1)) / (coming.length + 1))));
  }

  // the outermost skipping link runs farthest from the cards
  const least = Math.min(...plan.ids.map((id) => top.get(id)!));
  const most = Math.max(...plan.ids.map((id) => top.get(id)! + H));
  const channel = new Map<string, number>();
  for (const under of [false, true]) {
    const these = skips
      .filter((l) => plan.below.has(key(l)) === under)
      .sort((a, b) => col(b.to) - col(b.from) - (col(a.to) - col(a.from)) || (key(a) < key(b) ? -1 : 1));
    these.forEach((l, i) =>
      channel.set(key(l), under ? most + CHANNEL * (these.length - i) : least - CHANNEL * (these.length - i)),
    );
  }

  const laneX = new Map<string, number>();
  const columns = plan.order.length;
  for (let g = 0; g < columns - 1; g++) {
    const left = g * pitch + w;
    const right = left + COL_GAP;
    const lanes: Lane[] = [];
    for (const id of plan.order[g]) {
      const out = across.filter((l) => l.from === id);
      if (!out.length) continue;
      const ins = out.filter((l) => col(l.to) === g + 1).map((l) => entry.get(key(l))!);
      const ends = out.filter((l) => col(l.to) > g + 1).map((l) => channel.get(key(l))!);
      const ys = [mid(id), ...ins, ...ends];
      lanes.push({ id: `s:${id}`, outs: [mid(id)], ins, span: [Math.min(...ys), Math.max(...ys)] });
    }
    for (const l of skips.filter((one) => col(one.to) === g + 1)) {
      const ys = [channel.get(key(l))!, entry.get(key(l))!];
      lanes.push({ id: `a:${key(l)}`, outs: [], ins: [entry.get(key(l))!], span: [Math.min(...ys), Math.max(...ys)] });
    }
    for (const [id, x] of orderLanes(lanes, left, right)) laneX.set(id, x);
  }

  const cards = plan.ids.map((id) => ({ id, x: col(id) * pitch, y: top.get(id)! }));
  const at = new Map(cards.map((c) => [c.id, c]));
  const arrows: GraphArrow[] = links.map((l) => {
    const from = at.get(l.from)!;
    const to = at.get(l.to)!;
    if (col(l.to) === col(l.from)) {
      // a link inside one column runs down it, between the two cards
      const coming = links
        .filter((one) => one.to === l.to && col(one.from) === col(one.to))
        .sort((a, b) => top.get(a.from)! - top.get(b.from)!);
      const x = to.x + Math.round((w * (coming.indexOf(l) + 1)) / (coming.length + 1));
      const down = from.y < to.y;
      return {
        ...l,
        points: [
          [x, down ? from.y + H : from.y],
          [x, down ? to.y : to.y + H],
        ],
      };
    }
    const e = entry.get(key(l))!;
    const trunk = laneX.get(`s:${l.from}`)!;
    const start: Point[] = [
      [from.x + w, mid(l.from)],
      [trunk, mid(l.from)],
    ];
    if (col(l.to) - col(l.from) === 1) return { ...l, points: tidy([...start, [trunk, e], [to.x, e]]) };
    const ch = channel.get(key(l))!;
    const down = laneX.get(`a:${key(l)}`)!;
    return { ...l, points: tidy([...start, [trunk, ch], [down, ch], [down, e], [to.x, e]]) };
  });

  const crossings: [GraphLink, GraphLink][] = [];
  const segs = arrows.map((a) => segments(a.points));
  for (let i = 0; i < arrows.length; i++) {
    for (let j = i + 1; j < arrows.length; j++) {
      if (arrows[i].from === arrows[j].from) continue;
      if (segs[i].some((s) => segs[j].some((t) => meet(s, t)))) {
        crossings.push([
          { from: arrows[i].from, to: arrows[i].to },
          { from: arrows[j].from, to: arrows[j].to },
        ]);
      }
    }
  }
  let hits = 0;
  let length = 0;
  for (const s of segs.flat()) {
    length += Math.abs(s[1][0] - s[0][0]) + Math.abs(s[1][1] - s[0][1]);
    hits += cards.filter((c) => hitsCard(s, c, w)).length;
  }

  const roof = Math.min(least, ...[...channel.values()]);
  const floor = Math.max(most, ...[...channel.values()]);
  return {
    cards: cards.sort((a, b) => a.x - b.x || a.y - b.y).map((c) => ({ ...c, y: c.y - roof })),
    arrows: arrows.map((a) => ({ ...a, points: a.points.map(([x, y]) => [x, y - roof] as Point) })),
    crossings,
    hits,
    upward: links.filter((l) => col(l.to) === col(l.from) && top.get(l.from)! > top.get(l.to)!).length,
    length,
    width: columns * w + (columns - 1) * COL_GAP,
    height: floor - roof,
  };
}
