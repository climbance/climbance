import type { Drawing } from './diagram';
import type { Certs, RawCerts } from './certs';
import type { Graph, RawGraph } from './graph';

export type Format = 'choice' | 'short' | 'card' | 'estimate' | 'metric' | 'judge' | 'trace';
export type Status = 'unseen' | 'weak' | 'due' | 'learning' | 'retained';
export type Grade = 'k' | 'p' | 'n';

export interface TopicDef {
  slug: string;
  optional?: boolean;
  title: string;
  subs: string[];
  sub_titles?: Record<string, string>; // a subtopic's title, where the module gives one
  sub_techniques?: Record<string, string[]>; // a subtopic's vocabulary codes, where it names any
}

export interface CourseDef {
  title: string;
  order?: number;
  pass_ratio: number;
  kinds: string[];
  code_kinds?: string[];
  code_lang?: string;
  topic: TopicDef[];
}

export interface RawQuestion {
  id: string;
  topic: string;
  sub: string;
  level?: number;
  kind: string;
  prompt: string;
  format?: Format;
  code?: string;
  choices?: string[];
  answer?: string[] | string;
  accept?: string[];
  case?: boolean;
  key?: string[] | string; // a legacy string is read as one point
  traps?: string[];
  explain?: string;
  why?: string[];
  misconception_text?: Record<string, string>; // a wrong choice's letter to the belief it embodies
  misconception?: Record<string, string>; // a wrong choice's letter to the misconception's id
  concept?: string; // a module written by concept: the concept the question tests
  detail?: string | RawDetail; // a plain string is legacy, read as mechanism
  key_detail?: string[];
  traps_detail?: string[];
  lesson?: string; // "slug" or "slug#anchor"
  // an estimate drill: `content-repo/ai-drills.md`
  sent?: string;
  received?: string;
  given?: { name: string; label: string; value: number | string }[];
  working?: string[];
  computed?: number;
  factor?: number;
  unit?: string;
  // a pick-the-metric drill
  inputs?: string[];
  expected?: unknown[];
  a?: unknown[];
  b?: unknown[];
  candidates?: { metric: string; label: string }[];
  scores?: [number, number][];
  goal?: [number, number];
  // a spot-the-flaw drill, clean or one variant
  lines?: string[];
  input?: string;
  output?: string;
  span?: [number, number];
  fix?: string[];
  clean_output?: string;
  measured?: string[]; // a prompt's: each model's counts against the check
  // a read-the-trace drill
  steps?: TraceStep[];
  k?: number;
  corrected?: TraceStep[];
  end_state?: string;
  corrected_end_state?: string;
}

export interface RawDetail {
  mechanism?: string;
  example?: string;
  pitfalls?: string[];
  versions?: string;
  diagram?: string;
}

export interface Detail {
  mechanism: string;
  example: string; // monospace, verbatim
  pitfalls: string[];
  versions: string;
  diagram: string; // monospace, never reflowed
}

export interface FsrsRules {
  version: number;
  desired_retention: number;
  maximum_interval: number; // days
  learning_steps_minutes: number[];
  relearning_steps_minutes: number[];
  enable_fuzzing: boolean; // always false: replays must agree
  parameters: number[];
  mastered_stability_days: number;
}

export interface Rules {
  fsrs: FsrsRules;
  levels: Record<string, string>;
}

export interface Snapshot {
  format: number;
  rules?: { fsrs?: FsrsRules; levels?: Record<string, string> };
  courses: {
    slug: string;
    definition: CourseDef;
    questions: RawQuestion[];
    graph?: RawGraph;
    lesson_bodies?: Record<string, string>; // format 5
    certs?: RawCerts; // format 6
    drills?: RawQuestion[]; // apart from questions, which an installed app reads whole
  }[];
  diagrams?: Record<string, Drawing>; // the engine's own, beside format 6
}

export interface Topic {
  slug: string;
  optional: boolean;
  title: string;
  subs: string[];
  subTitles: Record<string, string>;
  subTechniques: Record<string, string[]>; // a subtopic's vocabulary codes, empty where it names none
}

export interface Course {
  slug: string;
  title: string;
  order: number;
  paused: boolean; // learner state from status records, not course content
  archived: boolean; // paused and hidden everywhere; see visibleCatalog
  graph: Graph | null; // prerequisites; null when absent or invalid
  graphErrors: string[]; // why a published graph is ignored
  lessonBodies: Record<string, string>; // Markdown by lesson slug; empty before format 5
  certs: Certs | null; // certifications; null when absent or invalid
  certsErrors: string[];
  passRatio: number;
  kinds: string[];
  codeLang: string;
  topics: Topic[];
}

export interface Question {
  course: string;
  id: string;
  topic: string;
  sub: string;
  level: number;
  kind: string;
  prompt: string;
  format: Format;
  code: string;
  choices: string[];
  answer: number[]; // indexes into choices, ascending
  accept: string[];
  caseSensitive: boolean;
  key: string[]; // card: points of the model answer
  traps: string[]; // card: known wrong claims
  explain: string;
  why: string[];
  misconceptions: string[]; // per choice, the belief a wrong one embodies; '' where none
  misconceptionIds: string[]; // per choice, the id of that belief; '' where none
  concept: string; // the concept's slug, '' outside a module written by concept
  detail: Detail | null;
  lesson: string; // "slug" or "slug#anchor": where this is taught; "" when unset
  keyDetail: string[]; // card: one explanation per point
  trapsDetail: string[]; // card: why each trap is wrong
  estimate: Estimate | null; // an estimate drill's stated numbers and its key
  metric: MetricItem | null; // a pick-the-metric drill's cases and scores; its candidates are the choices
  judge: JudgeItem | null; // a spot-the-flaw drill's lines and its witness
  trace: TraceItem | null; // a read-the-trace drill's runs and its key step
}

/** One step of an agent's run: a message, or a call as the reader rendered it beside its result. */
export type TraceStep = { say: string } | { call: string; result: string };

export interface TraceItem {
  steps: TraceStep[];
  k: number; // the first wrong step, 1-based
  corrected: TraceStep[]; // the corrected run from step k on
  endState: string;
  correctedEndState: string;
}

export interface JudgeItem {
  lines: string[];
  input: string; // the call the witness ran, as shown
  output: string; // what these lines gave on it
  flaw: { span: [number, number]; fix: string[]; cleanOutput: string } | null; // null on a clean item
  measured: string[]; // a prompt's, whose outputs are a model's answers; empty on code
}

export interface MetricItem {
  inputs: string[]; // empty where the item gives none
  expected: unknown[];
  a: unknown[];
  b: unknown[];
  scores: [number, number][]; // per candidate, system A's then B's
  goal: [number, number];
}

export interface Estimate {
  sent: string;
  received: string;
  given: { label: string; value: number | string }[];
  working: string[];
  computed: number;
  factor: number;
  unit: string;
}

export interface Group {
  course: string;
  topic: string;
  sub: string;
  level: number;
}

export interface AttemptRecord {
  t: string;
  course: string;
  id: string;
  ok: boolean;
  guess?: true;
  grade?: Grade;
  missed?: number[]; // card: 0-based points not recalled
  traps?: number[]; // card: 0-based traps fallen into
  wrong?: true; // card: something else said wrong
  measure?: Measure; // a test's answer, which the schedule skips
  estimate?: number; // an estimate drill's number, as the user gave it
  called_clean?: boolean; // a spot-the-flaw drill's verdict
  tapped?: number; // the 1-based line tapped as flawed
  located?: boolean; // whether that line is in the flawed span, on a flawed item
}

/** The raw answer a drill's record keeps beside `ok`. */
export type DrillFields = Pick<AttemptRecord, 'estimate' | 'called_clean' | 'tapped' | 'located'>;

/** The test an answer was given in: `core-package/knowledge/baseline-tests.md`. */
export type Measure = 'baseline' | 'delayed' | 'placement';

export type CourseStatus = 'active' | 'paused' | 'archived';

export interface StatusRecord {
  t: string;
  course: string;
  status: CourseStatus;
}

/** A raise of today's limit: the day's raises add up across devices. */
export interface RaiseRecord {
  t: string;
  n: number;
}

export interface LessonRecord {
  t: string;
  course: string;
  lesson: string;
  status: 'done' | 'undone';
}

export interface SessionRecord {
  t: string;
  mode: string;
  score: number;
  n: number;
  // a baseline or delayed test's topic and level
  course?: string;
  topic?: string;
  level?: number;
}

export interface Attempt {
  t: number; // epoch ms
  rating: number; // FSRS: 1 Again, 2 Hard, 3 Good; a pass is Good
}
