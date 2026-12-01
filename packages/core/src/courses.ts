import type { Drawing } from './diagram';
import { DEFAULT_FSRS } from './fsrs';
import { parseCerts, type CertRecord } from './certs';
import { parseGraph, type Graph, type RawGraph } from './graph';
import type {
  Course,
  Detail,
  Group,
  JudgeItem,
  TraceItem,
  LessonRecord,
  MetricItem,
  Topic,
  Question,
  RawDetail,
  RawQuestion,
  Rules,
  Snapshot,
  StatusRecord,
} from './types';

export const LETTERS = 'ABCDEFGH';

export const DEFAULT_RULES: Rules = {
  fsrs: DEFAULT_FSRS,
  levels: { '0': 'Foundation', '1': 'Associate', '2': 'Professional', '3': 'Expert' },
};

export function levels(rules: Rules): number[] {
  return Object.keys(rules.levels)
    .map(Number)
    .sort((a, b) => a - b);
}

const SHORT: Record<string, string> = { Foundation: 'Found.', Associate: 'Assoc.', Professional: 'Prof.' };

/** A level's name, e.g. "Associate"; `short` fits a table column ("Assoc."). */
export function levelName(rules: Rules, level: number, short = false): string {
  const name = rules.levels[String(level)] ?? `L${level}`;
  return short ? (SHORT[name] ?? name) : name;
}

export function groupKey(g: Group): string {
  return `${g.course}/${g.topic}/${g.sub}/${g.level}`;
}

export function qkey(q: { course: string; id: string }): string {
  return `${q.course}:${q.id}`;
}

export function asDetail(raw: string | RawDetail | undefined): Detail | null {
  if (!raw) return null;
  if (typeof raw === 'string') return { mechanism: raw, example: '', pitfalls: [], versions: '', diagram: '' };
  return {
    mechanism: raw.mechanism ?? '',
    example: raw.example ?? '',
    pitfalls: raw.pitfalls ?? [],
    versions: raw.versions ?? '',
    diagram: raw.diagram ?? '',
  };
}

export function parseQuestion(raw: RawQuestion, course: string): Question {
  const metric = raw.format === 'metric' ? metricOf(raw) : null;
  const answer = metric
    ? agreeing(metric.scores, metric.goal)
    : Array.from(raw.answer ?? []).map((a) => LETTERS.indexOf(a));
  return {
    course,
    id: raw.id,
    topic: raw.topic,
    sub: raw.sub,
    level: raw.level ?? 1,
    kind: raw.kind,
    prompt: raw.prompt,
    format: raw.format ?? 'choice',
    code: raw.code ?? '',
    choices: metric ? (raw.candidates ?? []).map((c) => c.label) : (raw.choices ?? []),
    answer: [...new Set(answer)].sort((a, b) => a - b),
    accept: raw.accept ?? [],
    caseSensitive: raw.case ?? false,
    key: typeof raw.key === 'string' ? [raw.key] : (raw.key ?? []),
    traps: raw.traps ?? [],
    explain: raw.explain ?? '',
    why: raw.why ?? [],
    misconceptions: (raw.choices ?? []).map((_, i) => raw.misconception_text?.[LETTERS[i]] ?? ''),
    misconceptionIds: (raw.choices ?? []).map((_, i) => raw.misconception?.[LETTERS[i]] ?? ''),
    concept: raw.concept ?? '',
    detail: asDetail(raw.detail),
    keyDetail: raw.key_detail ?? [],
    lesson: raw.lesson ?? '',
    trapsDetail: raw.traps_detail ?? [],
    estimate:
      raw.format === 'estimate'
        ? {
            sent: raw.sent ?? '',
            received: raw.received ?? '',
            given: (raw.given ?? []).map(({ label, value }) => ({ label, value })),
            working: raw.working ?? [],
            computed: raw.computed ?? 0,
            factor: raw.factor ?? 1,
            unit: raw.unit ?? '',
          }
        : null,
    metric,
    judge: raw.format === 'judge' ? judgeOf(raw) : null,
    trace: raw.format === 'trace' ? traceOf(raw) : null,
  };
}

function judgeOf(raw: RawQuestion): JudgeItem {
  const flaw = raw.span ? { span: raw.span, fix: raw.fix ?? [], cleanOutput: raw.clean_output ?? '' } : null;
  return {
    lines: raw.lines ?? [],
    input: raw.input ?? '',
    output: raw.output ?? '',
    flaw,
    measured: raw.measured ?? [],
  };
}

function traceOf(raw: RawQuestion): TraceItem {
  return {
    steps: raw.steps ?? [],
    k: raw.k ?? 1,
    corrected: raw.corrected ?? [],
    endState: raw.end_state ?? '',
    correctedEndState: raw.corrected_end_state ?? '',
  };
}

/** A pick-the-metric drill's key: the candidates putting first the system the goal puts first; a tie agrees with no goal. */
export function agreeing(scores: [number, number][], goal: [number, number]): number[] {
  const ahead = goal[0] > goal[1];
  return scores.flatMap(([a, b], i) => (a !== b && a > b === ahead ? [i] : []));
}

function metricOf(raw: RawQuestion): MetricItem {
  return {
    inputs: raw.inputs ?? [],
    expected: raw.expected ?? [],
    a: raw.a ?? [],
    b: raw.b ?? [],
    scores: raw.scores ?? [],
    goal: raw.goal ?? [0, 0],
  };
}

export interface Catalog {
  rules: Rules;
  lessonsDone?: Set<string>; // "course:lesson", from lesson records (learner state)
  certExams?: CertRecord[]; // certificate exam results, by time
  courses: Course[]; // sorted by (order, slug)
  questions: Question[]; // curriculum order: course, topic, subtopic
  diagrams: Record<string, Drawing>; // each Mermaid source's drawing
}

export function loadSnapshot(snap: Snapshot): Catalog {
  // Format 2 (Leitner rules) uses the built-in FSRS defaults; format 3 has no graphs.
  if (![2, 3, 4, 5, 6].includes(snap.format)) throw new Error(`unsupported courses.json format ${snap.format}`);
  const entries = snap.courses
    .map((c) => {
      const d = c.definition;
      const topics = d.topic.map((t) => ({
        slug: t.slug,
        optional: t.optional ?? false,
        title: t.title,
        subs: [...t.subs],
        subTitles: { ...t.sub_titles },
        subTechniques: { ...t.sub_techniques },
      }));
      const graph = courseGraph(c.graph, topics);
      const course: Course = {
        slug: c.slug,
        title: d.title,
        order: d.order ?? 100,
        paused: false,
        archived: false,
        ...graph,
        lessonBodies: c.lesson_bodies ?? {},
        certs: null,
        certsErrors: [],
        passRatio: d.pass_ratio,
        kinds: [...d.kinds],
        codeLang: d.code_lang ?? '',
        topics: curriculumTopics(topics, graph.graph),
      };
      if (c.certs) {
        // Never throw on bad content: certificates are dropped with their errors kept.
        try {
          const { certs, errors } = parseCerts(c.certs, course);
          course.certs = certs;
          course.certsErrors = errors;
        } catch (e) {
          course.certsErrors = [String(e)];
        }
      }
      return { course, raws: [...c.questions, ...(c.drills ?? [])] };
    })
    .sort((a, b) =>
      a.course.order !== b.course.order ? a.course.order - b.course.order : cmp(a.course.slug, b.course.slug),
    );
  const questions: Question[] = [];
  for (const { course, raws } of entries) {
    for (const t of course.topics) {
      for (const s of t.subs) {
        for (const raw of raws) {
          if (raw.topic === t.slug && raw.sub === s) questions.push(parseQuestion(raw, course.slug));
        }
      }
    }
  }
  const rules: Rules = {
    fsrs: (snap.format === 3 && snap.rules?.fsrs) || DEFAULT_RULES.fsrs,
    levels: { ...DEFAULT_RULES.levels, ...snap.rules?.levels },
  };
  return { rules, courses: entries.map((e) => e.course), questions, diagrams: snap.diagrams ?? {} };
}

export function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Curriculum order: topic, level, subtopic. */
export function courseGroups(c: Course, rules: Rules, topics: Topic[] = c.topics): Group[] {
  const out: Group[] = [];
  for (const t of topics)
    for (const level of levels(rules))
      for (const sub of t.subs) out.push({ course: c.slug, topic: t.slug, sub, level });
  return out;
}

/** Newest status record per course wins (stable by `t`, so file order breaks ties); default active. */
export function courseStatuses(records: StatusRecord[]): Map<string, StatusRecord['status']> {
  const sorted = [...records].sort((a, b) => cmp(a.t, b.t));
  return new Map(sorted.map((r) => [r.course, r.status]));
}

export function withStatuses(cat: Catalog, records: StatusRecord[]): Catalog {
  const latest = courseStatuses(records);
  return {
    ...cat,
    // Archived does everything paused does, so it sets both.
    courses: cat.courses.map((c) => ({
      ...c,
      paused: latest.get(c.slug) === 'paused' || latest.get(c.slug) === 'archived',
      archived: latest.get(c.slug) === 'archived',
    })),
  };
}

/** A course's graph, never throwing: anything malformed is ignored with its errors kept. */
function courseGraph(raw: RawGraph | undefined, topics: Topic[]): { graph: Graph | null; graphErrors: string[] } {
  if (!raw) return { graph: null, graphErrors: [] };
  try {
    const { graph, errors } = parseGraph(raw, new Set(topics.flatMap((t) => t.subs)));
    return { graph, graphErrors: errors };
  } catch (e) {
    return { graph: null, graphErrors: [String(e)] };
  }
}

function curriculumTopics(topics: Topic[], graph: Graph | null): Topic[] {
  if (!graph?.edges.length) return topics;

  const bySub = new Map(topics.flatMap((topic) => topic.subs.map((sub) => [sub, topic] as const)));
  const direct = new Map(topics.map((topic) => [topic, new Set<Topic>()]));
  for (const [from, to] of graph.edges) {
    const topic = bySub.get(from);
    const need = bySub.get(to);
    if (topic && need && topic !== need) direct.get(topic)?.add(need);
  }

  const reachable = new Map(topics.map((topic) => {
    const seen = new Set([topic]);
    for (const current of seen) {
      for (const need of direct.get(current) ?? []) seen.add(need);
    }
    return [topic, seen] as const;
  }));

  // Different subtopics can create a cycle between topics. Keep external needs.
  const needs = new Map(topics.map((topic) => [
    topic,
    [...(reachable.get(topic) ?? [])].filter((need) => !reachable.get(need)?.has(topic)),
  ]));
  const remaining = new Set(topics);
  const ordered: Topic[] = [];
  while (remaining.size) {
    const ready = [...remaining].find((topic) => needs.get(topic)?.every((need) => !remaining.has(need)));
    if (!ready) return topics;
    ordered.push(ready);
    remaining.delete(ready);
  }
  return ordered;
}

export function topicOf(c: Course, sub: string): string | null {
  return c.topics.find((t) => t.subs.includes(sub))?.slug ?? null;
}

/** A topic's subtopics, shallow prerequisites first, listing order otherwise. */
export function subsByDepth(c: Course, t: Topic): string[] {
  const d = (s: string) => c.graph?.depth(s) ?? 0;
  return t.subs
    .map((s, i) => ({ s, i }))
    .sort((a, b) => d(a.s) - d(b.s) || a.i - b.i)
    .map((x) => x.s);
}

/** "unlocks generators, decorators" for a subtopic others list as a prerequisite, else "". */
export function unlocksLabel(c: Course, sub: string): string {
  const next = c.graph?.unlocks(sub) ?? [];
  // titles, as every subtopic reads: `content-repo/modules.md`
  return next.length ? `unlocks ${next.map((one) => subTitle(c, one)).join(', ')}` : '';
}

/** Lessons done: the newest record per (course, lesson) across devices, stable by `t`. */
export function withLessons(cat: Catalog, records: LessonRecord[]): Catalog {
  const latest = new Map<string, string>();
  for (const r of [...records].sort((a, b) => cmp(a.t, b.t))) latest.set(`${r.course}:${r.lesson}`, r.status);
  return { ...cat, lessonsDone: new Set([...latest].filter(([, v]) => v === 'done').map(([k]) => k)) };
}

/** The catalog the app shows: archived courses removed (their progress stays in the logs). */
export function visibleCatalog(cat: Catalog): Catalog {
  return cat.courses.some((c) => c.archived) ? { ...cat, courses: cat.courses.filter((c) => !c.archived) } : cat;
}

/** Certificate exam results (learner state), sorted by time. */
export function withCertExams(cat: Catalog, records: CertRecord[]): Catalog {
  return { ...cat, certExams: [...records].sort((a, b) => cmp(a.t, b.t)) };
}

/** A subtopic's title, or its slug where the module gives none. */
export function subTitle(c: Course | undefined, sub: string): string {
  for (const t of c?.topics ?? []) if (sub in t.subTitles) return t.subTitles[sub];
  return sub;
}

/** A topic's title, or its slug where the module has no such topic. */
export function topicTitle(c: Course | undefined, topic: string): string {
  return c?.topics.find((t) => t.slug === topic)?.title ?? topic;
}

export const topicKey = (course: string, topic: string) => `${course}/${topic}`;

/** A topic named with its module, where nothing around it names the module. */
export function moduleTopicTitle(c: Course | undefined, topic: string): string {
  const title = topicTitle(c, topic);
  return c ? `${c.title} · ${title}` : title;
}
