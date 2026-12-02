import { certStates, STATE_LABEL, type CertRecord } from './certs';
import { visibleCatalog, withCertExams, withLessons, withStatuses, type Catalog } from './courses';
import { delayedOffer, type DelayedOffer } from './delayed';
import type { Focus } from './focus';
import { FOUNDATIONS_COMPLETE, foundationsProgress } from './foundations';
import {
  drillQueue,
  focusQueue,
  focusScope,
  nextQueue,
  reviewQueue,
  type DrillScope,
  type Queue,
} from './queue';
import { passed, type Board } from './schedule';
import { readyCert } from './certview';
import { readyLesson } from './lessons';
import { bySavedOrder } from './order';
import { counted, groupLabel, nextUpView, type EmptyAction, type NextUpView, type QueueCounts } from './screens';
import type { Course, LessonRecord, SessionRecord, Status, StatusRecord } from './types';

export interface LearnerRecords {
  statuses: StatusRecord[];
  lessons: LessonRecord[];
  certs: CertRecord[];
}

/**
 * The catalog as one user reads it: the snapshot with the user's module
 * statuses, lesson marks and certification exams applied. `catalog` hides the
 * archived modules, which `archived` lists for restoring.
 */
export function learnerCatalog(raw: Catalog, r: LearnerRecords): { catalog: Catalog; archived: Course[] } {
  const full = withCertExams(withLessons(withStatuses(raw, r.statuses), r.lessons), r.certs);
  return { catalog: visibleCatalog(full), archived: full.courses.filter((c) => c.archived) };
}

/** Builds a board over one module, or over every one, serving `include` even where it is paused. */
export type BoardOf = (only: string | null, include?: string | null) => Board | null;

/** The queue Continue would open, and the board its picks read. */
export interface ContinuePlan {
  b: Board;
  queue: Queue;
  course: string | null;
  include: string | null; // the focus's module, served while paused
}

/** A module picked on the home sets the focus aside. */
export function continuePlan(
  board: BoardOf,
  focus: Focus | null,
  only: string | null,
  limit: number,
): ContinuePlan | null {
  if (!only && focus) {
    const b = board(null, focus.course);
    return b ? { b, queue: focusQueue(b, focus, limit), course: null, include: focus.course } : null;
  }
  const b = board(only);
  return b ? { b, queue: nextQueue(b, limit), course: only, include: null } : null;
}

// a plain review queue serves the weak and due questions alone: `core-package/knowledge/queues.md`
export const REVIEW_WANT: Status[] = ['weak', 'due'];

export type QueueMode = 'next' | 'review' | 'drill';

/** What a queue starts on by its mode: a drill on its scope, a review over every module, or Continue's queue. */
export function queueStart(
  mode: QueueMode,
  scope: DrillScope | null,
  learner: { board: BoardOf; focus: Focus | null; newLimit: number },
): { queue: Queue; course: string | null; include: string | null } | null {
  if (mode === 'drill') {
    // named explicitly, so a paused module serves too
    const b = scope ? learner.board(scope.course) : null;
    return b && scope ? { queue: drillQueue(b, scope, learner.newLimit), course: scope.course, include: null } : null;
  }
  if (mode === 'review') {
    const all = learner.board(null);
    return all ? { queue: reviewQueue(all, REVIEW_WANT), course: null, include: null } : null;
  }
  const plan = continuePlan(learner.board, learner.focus, null, learner.newLimit);
  return plan && { queue: plan.queue, course: plan.course, include: plan.include };
}

export interface ContinueCounts extends QueueCounts {
  reviewAll: number; // all due reviews when strict focus leaves some out
  delayedOutside: DelayedOffer | null;
  empty: boolean;
  blocked: boolean; // the day's limit alone empties the queue
}

// Continue is offered once a plan is counted: a press before then would start
// nothing, and an empty plan is pressed to learn why nothing is ready
export const continueOffered = (counts: ContinueCounts | null | undefined): counts is ContinueCounts => !!counts;

export function continueCounts(
  p: ContinuePlan, all: Board, now: number, sessions: readonly SessionRecord[] = [],
): ContinueCounts {
  const { b, queue } = p;
  const delayed = delayedOffer(b, queue, sessions, now);
  let reviewAll = 0;
  if (queue.strict) {
    const reviews = reviewQueue(all, REVIEW_WANT).reviews(all, now);
    const inFocus = new Set(queue.scope);
    if (reviews.some((q) => !inFocus.has(q))) reviewAll = reviews.length;
  }
  return {
    reviews: queue.reviews(b, now).length,
    learning: queue.stepping(b, now).count,
    newLeft: queue.newLeft(b, now),
    reviewAll,
    delayedOutside: delayedOffer(b, queue, sessions, now, true),
    ...(delayed ? { empty: false, blocked: false } : queue.availability(b, now)),
  };
}

/** The module rows in the user's order, as the board and the knowledge home both list them. */
export function orderedModuleRows(b: Board, order: readonly string[], now: number): ModuleRow[] {
  return bySavedOrder(moduleRows(b, now), (row) => row.c.slug, order);
}

/** The knowledge home: its module rows, then the lesson and the certification the rules would take next. */
export function knowledgeHome(b: Board, order: string[], certExams: CertRecord[], now: number) {
  return {
    rows: orderedModuleRows(b, order, now),
    toRead: readyLesson(b, order),
    toTake: readyCert(b, order, certExams),
  };
}

/** What a client does for Continue's one act when nothing is ready, in this order. */
export interface ContinueAct {
  raise: boolean; // store a raise of today's limit
  clearFocus: boolean;
  open: 'queue' | 'review' | 'certs' | null;
}

export function continueAct(kind: EmptyAction): ContinueAct {
  if (kind === 'raise') return { raise: true, clearFocus: false, open: 'queue' };
  if (kind === 'review') return { raise: false, clearFocus: false, open: 'review' };
  if (kind === 'certs') return { raise: false, clearFocus: false, open: 'certs' };
  return { raise: false, clearFocus: true, open: null };
}

/** A module's row on the home: what comes next in it, and how much it holds and owes. */
export interface ModuleRow {
  c: Course;
  view: NextUpView;
  total: number;
  toReview: number; // weak and due questions in the core
  passed: number; // core questions passed at least once
}

/** A module row's note: the group next up, and what it is waiting for. */
export const moduleRowNote = (row: ModuleRow) => [row.view.title, row.view.detail].filter(Boolean).join(' · ');

export function moduleRows(b: Board, now: number): ModuleRow[] {
  const all = b.coreQuestions();
  return b.courses.map((c) => {
    const qs = all.filter((q) => q.course === c.slug);
    const progress = b.catalog.foundations ? foundationsProgress(b, c) : null;
    return {
      c,
      view: nextUpView(b, c),
      total: progress?.total ?? qs.length,
      toReview: qs.filter((q) => b.toReview(q, now)).length,
      passed: progress?.passed ?? qs.filter((q) => passed(b.attempts(q))).length,
    };
  });
}

export type FocusPart = 'retained' | 'learning' | 'review' | 'unseen';

/** The focus panel: how far the focus is along, what is owed now, and what comes next. */
export interface FocusView {
  total: number;
  parts: { k: FocusPart; v: number; label: string }[]; // in the bar's order
  locked: number;
  summary: string;
  due: number;
  learning: number;
  newLeft: number;
  next: string | null; // the first open group with new work inside the focus
  cert: string | null; // a certification focus's state, coverage and retention
}

const PART_LABEL: Record<FocusPart, string> = {
  retained: 'retained',
  learning: 'learning',
  review: 'to review',
  unseen: 'unseen',
};

export function focusView(b: Board, focus: Focus, queue: Queue, exams: CertRecord[], now: number): FocusView {
  const qs = focusScope(b, focus);
  const inScope = new Set(qs);
  const n: Record<FocusPart, number> = { retained: 0, learning: 0, review: 0, unseen: 0 };
  let locked = 0;
  for (const q of qs) {
    const s = b.status(q, now);
    if (s === 'retained' || s === 'learning' || s === 'unseen') n[s]++;
    else n.review++;
    if (s === 'unseen' && !b.unlocked(q)) locked++;
  }
  const parts = (Object.keys(PART_LABEL) as FocusPart[]).map((k) => ({ k, v: n[k], label: PART_LABEL[k] }));
  const shown = parts.filter((p) => p.v).map((p) => `${p.v} ${p.label}`);
  const c = b.course(focus.course);
  const group = c ? b.frontier(c, focus.topic).find((g) => b.groupQuestions(g).some((q) => inScope.has(q))) : undefined;
  const cert = focus.cert && c ? certStates(b, c, exams).get(focus.cert) : undefined;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return {
    total: qs.length,
    parts,
    locked,
    summary: `${counted(qs.length, 'question')} · ${shown.join(' · ')}${locked ? ` (${locked} locked)` : ''}`,
    due: queue.reviews(b, now).length,
    learning: queue.stepping(b, now).count,
    newLeft: queue.newLeft(b, now),
    // a topic focus names its topic already
    next:
      c && group
        ? `${groupLabel(c, b.rules, group, !focus.topic)} · ${b.nPassed(group)}/${b.groupQuestions(group).length}`
        : null,
    cert: cert
      ? `${b.catalog.foundations && cert.state === 'earned' ? FOUNDATIONS_COMPLETE : STATE_LABEL[cert.state]} · coverage ${pct(cert.coverage)} · retention ${pct(cert.retention)}`
      : null,
  };
}
