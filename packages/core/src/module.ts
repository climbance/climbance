import { subsByDepth, subTitle } from './courses';
import { placementOpen } from './placement';
import { drillQueue, type DrillScope, type Queue } from './queue';
import { foundationsProgress } from './foundations';
import type { Board } from './schedule';
import { counted } from './screens';
import type { Course } from './types';

export function foundationsTopics(b: Board, c: Course) {
  return c.topics.map((t) => ({
    ...t,
    placeable: placementOpen(b, c.slug, t.slug),
    progress: foundationsProgress(b, c, t.slug),
    rows: subsByDepth(c, t).map((sub) => ({
      sub,
      title: subTitle(c, sub),
      progress: foundationsProgress(b, c, t.slug, sub),
    })),
  }));
}

/** The queue and counts for a drill in the AI Engineering picker. */
export interface StartPreview {
  queue: Queue;
  reviews: number;
  newLeft: number;
  empty: boolean;
  label: string;
}

export function startPreview(b: Board, scope: DrillScope, limit: number, now: number): StartPreview {
  const queue = drillQueue(b, scope, limit);
  const reviews = queue.reviews(b, now).length;
  const newLeft = queue.newLeft(b, now);
  const empty = queue.isEmpty(b, now);
  const label = empty ? 'Nothing ready here' : `Start · ${counted(reviews, 'review')} · ${newLeft} new`;
  return { queue, reviews, newLeft, empty, label };
}

/** The module's questions due for review now. */
export function dueCount(b: Board, now: number): number {
  return b.coreQuestions().filter((q) => b.toReview(q, now)).length;
}
