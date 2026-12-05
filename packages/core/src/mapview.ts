import { subTitle } from './courses';
import { type Focus } from './focus';
import { lineage, type ClusterLayout, type MapEdge, type PlacedNode } from './layout';
import type { Board } from './schedule';
import type { Course } from './types';

/**
 * Where a map opens: the focus's subtopic or topic where it aims inside the
 * module, else the first group with new work, centred across the view and a
 * third of the way down it, as a scroll offset at `scale`. Null where no node
 * is found, and the map is then fitted whole.
 */
export function mapOpening(
  b: Board,
  c: Course,
  nodes: readonly PlacedNode[],
  view: { w: number; h: number },
  scale: number,
  focus: Focus | null = null,
): { left: number; top: number } | null {
  const n = nodes.find((one) => one.kind === 'quiz' && one.sub === openingSub(b, c, nodes, focus));
  if (!n) return null;
  return {
    left: (n.x + MAP_DIMS.nodeW / 2) * scale - view.w / 2,
    top: (n.y + MAP_DIMS.nodeH / 2) * scale - view.h / 3,
  };
}

// the focus's subtopic, the first group with new work inside its topic, or the module's first
function openingSub(b: Board, c: Course, nodes: readonly PlacedNode[], focus: Focus | null): string | undefined {
  const frontier = b.frontier(c, focus?.course === c.slug && !focus.cert ? focus.topic : null);
  if (focus?.course === c.slug && !focus.cert) {
    if (focus.sub) return focus.sub;
    if (focus.topic)
      return (
        frontier.find((g) => g.topic === focus.topic)?.sub ??
        nodes.find((n) => n.kind === 'quiz' && n.topic === focus.topic)?.sub
      );
  }
  return frontier[0]?.sub;
}

/** The sizes a module's map is laid out at, on both clients. */
export const MAP_DIMS = { nodeW: 164, nodeH: 56, col: 200, row: 74, pad: 16, header: 32, gapX: 96, gapY: 40 };

/** Subtopics upstream (`up`) or downstream of `start` in the real prerequisite graph. */
export function reach(c: Course, start: string[], up: boolean): Set<string> {
  const out = new Set(start);
  const stack = [...start];
  while (stack.length) {
    const s = stack.pop()!;
    for (const [f, t] of c.graph?.edges ?? []) {
      const next = up ? (f === s ? t : null) : t === s ? f : null;
      if (next && !out.has(next)) {
        out.add(next);
        stack.push(next);
      }
    }
  }
  return out;
}

/**
 * What the map lights: the picked node's lineage across clusters, with the
 * clusters it passes through. With nothing picked, a
 * certification focus lights its scope. Null lights everything.
 */
export function mapLit(
  c: Course,
  layout: ClusterLayout,
  picked: string | null,
  focus: Focus | null,
): Set<string> | null {
  const around = (subs: Set<string>) => {
    const out = new Set(subs);
    for (const s of subs) {
      const t = c.topics.find((x) => x.subs.includes(s))?.slug;
      if (t) out.add(`cluster:${t}`);
    }
    return out;
  };
  if (picked?.startsWith('lesson:')) return lineage(layout.edges, picked);
  if (picked) return around(new Set([...reach(c, [picked], true), ...reach(c, [picked], false)]));
  if (focus?.cert && focus.course === c.slug && focus.scope) {
    return around(new Set([...focus.scope].map((g) => g.slice(0, g.lastIndexOf('@')))));
  }
  return null;
}

/** A lesson node's panel: its state, what it teaches and needs, and its pretest so far. */
export interface LessonView {
  title: string;
  state: string;
  teaches: string;
  pretest: string | null;
}

export function lessonView(b: Board, c: Course, slug: string): LessonView | null {
  const x = c.graph?.lesson(slug);
  if (!x) return null;
  const state = b.lessonState(c, x);
  return {
    title: x.title,
    state,
    teaches: `Teaches: ${x.teaches.map(([sub]) => subTitle(c, sub)).join(', ')}`,
    pretest:
      state === 'done' || b.pretestByTest(c, x)
        ? null
        : `Pretest: ${Math.min(b.tried(c, x), x.pretest)}/${x.pretest} questions tried`,
  };
}

/** The lesson a `lesson:<slug>` node or reference names; null for any other. */
export function lessonSlug(node: string): string | null {
  return node.startsWith('lesson:') ? node.slice(7) : null;
}

/** A label cut to `n` characters, the last an ellipsis. */
export function cut(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Topic titles by slug for the map clusters. */
export function mapTitles(c: Course): Map<string, string> {
  return new Map(c.topics.map((t) => [t.slug, t.title]));
}

export interface EdgePath {
  edge: MapEdge;
  d: string; // an SVG path: a horizontal bezier from the prerequisite's right side
  dash: [number, number] | null; // dotted for a lesson, dashed for an offset or an edge between topics
}

/** Each drawable edge of the map, as a path in the layout's coordinates. */
export function edgePaths(layout: {
  nodes: Pick<PlacedNode, 'sub' | 'x' | 'y'>[];
  clusters: ClusterLayout['clusters'];
  edges: MapEdge[];
}): EdgePath[] {
  const { nodeW: W, nodeH: H } = MAP_DIMS;
  const at = new Map(layout.nodes.map((n) => [n.sub, n]));
  const boxes = new Map(layout.clusters.map((k) => [`cluster:${k.topic}`, k]));
  return layout.edges.flatMap((edge) => {
    const a = at.get(edge.from) ?? boxes.get(edge.from);
    const z = at.get(edge.to) ?? boxes.get(edge.to);
    if (!a || !z) return [];
    const [x1, y1, x2, y2] = [
      a.x + ('w' in a ? a.w : W), a.y + ('h' in a ? a.h : H) / 2,
      z.x, z.y + ('h' in z ? z.h : H) / 2,
    ];
    const mid = (x1 + x2) / 2;
    const dash: EdgePath['dash'] =
      edge.kind === 'teaches' ? [2, 3] : edge.offset || boxes.has(edge.from) ? [6, 4] : null;
    return [{ edge, d: `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`, dash }];
  });
}
