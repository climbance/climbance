import type { CertRecord } from './certs';
import { withCertExams, withLessons, withStatuses, type Catalog } from './courses';
import { delayedOffer } from './delayed';
import { foundationsProgress } from './foundations';
import {
  drillQueue,
  nextQueue,
  reviewQueue,
  type DrillScope,
  type Queue,
} from './queue';
import { passed, type Board } from './schedule';
import { readyCert } from './certview';
import { readyLesson } from './lessons';
import { byKnowledgeOrder } from './order';
import { nextUpView, type NextUpView, type QueueCounts } from './screens';
import type { Course, LessonRecord, SessionRecord, Status, StatusRecord } from './types';

export interface LearnerRecords {
  statuses: StatusRecord[];
  lessons: LessonRecord[];
  certs: CertRecord[];
}

/**
 * The catalog as one user reads it: the snapshot with the user's module
 * statuses, lesson marks and certification exams applied.
 */
export function learnerCatalog(raw: Catalog, r: LearnerRecords): Catalog {
  return withCertExams(withLessons(withStatuses(raw, r.statuses), r.lessons), r.certs);
}

/** Builds a board over one module, or across active modules. */
export type BoardOf = (only: string | null) => Board | null;

/** The queue Continue would open, and the board its picks read. */
export interface ContinuePlan {
  b: Board;
  queue: Queue;
  course: string | null;
}

/** Continue across active modules or an explicitly selected module. */
export function continuePlan(
  board: BoardOf,
  only: string | null,
  limit: number,
): ContinuePlan | null {
  const b = board(only);
  return b ? { b, queue: nextQueue(b, limit), course: only } : null;
}

// a plain review queue serves the weak and due questions alone: `core-package/knowledge/queues.md`
export const REVIEW_WANT: Status[] = ['weak', 'due'];

export type QueueMode = 'next' | 'review' | 'drill';

/** What a queue starts on by its mode: a drill on its scope, a review over every module, or Continue's queue. */
export function queueStart(
  mode: QueueMode,
  scope: DrillScope | null,
  learner: { board: BoardOf; newLimit: number },
): { queue: Queue; course: string | null } | null {
  if (mode === 'drill') {
    // named explicitly, so a paused module serves too
    const b = scope ? learner.board(scope.course) : null;
    return b && scope ? { queue: drillQueue(b, scope, learner.newLimit), course: scope.course } : null;
  }
  if (mode === 'review') {
    const all = learner.board(null);
    return all ? { queue: reviewQueue(all, REVIEW_WANT), course: null } : null;
  }
  return continuePlan(learner.board, null, learner.newLimit);
}

export interface ContinueCounts extends QueueCounts {
  empty: boolean;
  blocked: boolean; // the day's limit alone empties the queue
}

// Continue is offered once a plan is counted: a press before then would start
// nothing, and an empty plan is pressed to learn why nothing is ready
export const continueOffered = (counts: ContinueCounts | null | undefined): counts is ContinueCounts => !!counts;

export function continueCounts(
  p: ContinuePlan, now: number, sessions: readonly SessionRecord[] = [],
): ContinueCounts {
  const { b, queue } = p;
  const delayed = delayedOffer(b, queue, sessions, now);
  return {
    reviews: queue.reviews(b, now).length,
    learning: queue.stepping(b, now).count,
    newLeft: queue.newLeft(b, now),
    ...(delayed ? { empty: false, blocked: false } : queue.availability(b, now)),
  };
}

/** The knowledge home: its module rows, then the lesson and the certification the rules would take next. */
export function knowledgeHome(b: Board, certExams: CertRecord[], now: number) {
  return {
    rows: byKnowledgeOrder(moduleRows(b, now), (row) => row.c.slug),
    toRead: readyLesson(b),
    toTake: readyCert(b, certExams),
  };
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
