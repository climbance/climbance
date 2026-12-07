import { subTitle } from './courses';
import { continuePlan, moduleRows, type BoardOf } from './home';
import { byKnowledgeOrder } from './order';
import type { Stat } from './practice';
import { dayStart } from './queue';
import type { Board } from './schedule';
import { nextUpView } from './screens';
import { reviewWhen, type StudyNext } from './studynext';
import type { Course } from './types';
import {
  ANSWERED_TODAY, DUE_TODAY, dueStat, NEW_LEFT_TODAY, NEXT_REVIEW, nextSub, NO_REVIEW, passedOf, questionsStat,
  topicsLine,
} from './words/home';

// the overview's modules and its progress panel: `web-app/pages/knowledge/home/`

/** A module's row on the overview: what comes next in a started module, what a fresh one covers. */
export interface OverviewRow {
  c: Course;
  started: boolean;
  note: string;
  stats: Stat[];
  progress: { value: number; total: number } | null;
}

const DAY = 86_400_000;

/** A module is started once the learner answered one of its questions or read one of its lessons. */
function started(b: Board, c: Course): boolean {
  return (
    b.questions().some((q) => q.course === c.slug && b.attempts(q).length > 0) ||
    b.lessons(c).some((x) => b.lessonDone(c, x))
  );
}

/** The overview's rows: started modules first, each part in the shared module order. */
export function overviewRows(b: Board, now: number): OverviewRow[] {
  const rows = byKnowledgeOrder(moduleRows(b, now), (row) => row.c.slug).map((row): OverviewRow => {
    const { c } = row;
    if (!started(b, c)) {
      const names = [...c.topics].sort((x, y) => Number(!!x.optional) - Number(!!y.optional)).map((t) => t.title);
      return { c, started: false, note: topicsLine(names), stats: [questionsStat(row.total)], progress: null };
    }
    const next = b.nextUp(c);
    return {
      c,
      started: true,
      note: next ? nextSub(subTitle(c, next.group.sub)) : nextUpView(b, c).title,
      stats: [passedOf(row.passed, row.total), ...(row.toReview ? [dueStat(row.toReview)] : [])],
      progress: { value: row.passed, total: row.total },
    };
  });
  return [...rows.filter((r) => r.started), ...rows.filter((r) => !r.started)];
}

/** The right column once the learner has answered: questions passed, then today's two rows. */
export interface OverviewProgress {
  passed: number;
  total: number;
  rows: { label: string; value: string | number }[];
}

/** Counted over the modules included in daily study alone, as the hero is. */
export function overviewProgress(board: BoardOf, limit: number, pick: StudyNext, now: number): OverviewProgress | null {
  const plan = continuePlan(board, null, limit);
  if (!plan) return null;
  const { b, queue } = plan;
  const served = new Set(b.served.map((c) => c.slug));
  const mine = moduleRows(b, now).filter((row) => served.has(row.c.slug));
  const passed = mine.reduce((n, row) => n + row.passed, 0);
  const total = mine.reduce((n, row) => n + row.total, 0);
  if (pick.kind === 'done') {
    const next = pick.next === null ? NO_REVIEW : reviewWhen(pick.next, now);
    return {
      passed,
      total,
      rows: [
        { label: ANSWERED_TODAY, value: pick.reviewsToday + pick.newToday },
        { label: NEXT_REVIEW, value: next },
      ],
    };
  }
  const end = dayStart(now) + DAY;
  const dueToday = queue.scope.filter((q) => {
    if (!b.attempts(q).length) return false;
    const due = b.memory(q)?.due;
    return b.toReview(q, now) || (due != null && due < end);
  }).length;
  return {
    passed,
    total,
    rows: [
      { label: DUE_TODAY, value: dueToday },
      { label: NEW_LEFT_TODAY, value: Math.min(queue.newLeft(b, now), queue.unseenOpen(b)) },
    ],
  };
}
