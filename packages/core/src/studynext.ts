import { subTitle, topicTitle } from './courses';
import { takenOn } from './delayed';
import { lessonMinutes } from './lessons';
import { continuePlan, type BoardOf } from './home';
import { dayStart, LEARN_AHEAD, NEW_STEP, type Queue } from './queue';
import { QueueRun, type QueueSource } from './run';
import type { Board } from './schedule';
import type { Course, Question } from './types';
import {
  addNew, AHEAD_NOTE, baselineFirst, continueLabel, delayedFirst, delayedTitle, DONE_FOR_TODAY, doneToday,
  lessonFirst, moduleTopic, newLeftIn, nextReview, NOTHING_DUE, placementFirst, REVIEW_NOTE, reviewTitle,
  START_THE_REVIEW, startingWith, STUDY_NEXT, thenNew,
} from './words/home';
import { START_HERE } from './words/pages';
import { BASELINE_TAKE } from './words/queue';

// The overview's hero: what Continue's queue serves first, read from the run
// the queue page starts: `web-app/pages/knowledge/home/`

/** The new material after the reviews: the module and the subtopic it starts in. */
export interface Then {
  c: Course;
  sub: string;
  newLeft: number;
}

export type StudyNext =
  | { kind: 'review'; count: number; then: Then | null }
  | { kind: 'ahead'; count: number }
  | { kind: 'lesson'; c: Course; sub: string; minutes: number; newLeft: number }
  | { kind: 'new'; c: Course; topic: string; sub: string; newLeft: number }
  | { kind: 'baseline'; c: Course; topic: string; questions: number; newLeft: number }
  | { kind: 'placement'; c: Course; topic: string; newLeft: number }
  | { kind: 'delayed'; c: Course; topic: string; questions: number; since: string }
  | { kind: 'done'; next: number | null; reviewsToday: number; newToday: number; raise: boolean };

export interface StudyNextInput {
  board: BoardOf;
  limit: number; // today's new-question limit
  src: QueueSource;
  now: number;
}

/** The first item Continue's queue serves now, and what the hero says of it. */
export function studyNext({ board, limit, src, now }: StudyNextInput): StudyNext | null {
  const plan = continuePlan(board, null, limit);
  const run = continuePlan(board, null, limit);
  if (!plan || !run) return null;
  const { b, queue } = plan;
  // the queue never serves more new questions than there are to get
  const newLeft = Math.min(queue.newLeft(b, now), queue.unseenOpen(b));
  const material = queue.nextMaterial(b, now);
  const started = new QueueRun(run.queue, 'next', null, src, now);
  const first = started.current;
  if (!first) return done(b, queue, now);
  if ('delayed' in first) {
    const d = first.delayed;
    const questions = started.delayedPlan?.questions.length ?? 0;
    return { kind: 'delayed', c: d.course, topic: d.topic, questions, since: d.since };
  }
  if ('baseline' in first) {
    const questions = started.baselinePlan?.questions.length ?? 0;
    return { kind: 'baseline', c: first.baseline.course, topic: first.baseline.topic, questions, newLeft };
  }
  if ('placement' in first) {
    return { kind: 'placement', c: first.placement.course, topic: first.placement.topic, newLeft };
  }
  if ('lesson' in first) {
    const { course: c, lesson } = first.lesson;
    const sub = material?.lesson?.slug === lesson.slug ? material.group.sub : lesson.teaches[0][0];
    return { kind: 'lesson', c, sub, minutes: lessonMinutes(c, lesson), newLeft };
  }
  const q = first.q;
  if (first.early) return { kind: 'ahead', count: aheadCount(b, queue, now) };
  if (first.fresh) return { kind: 'new', c: courseOf(b, q), topic: q.topic, sub: q.sub, newLeft };
  const then = material && newLeft > 0 ? { c: material.c, sub: material.group.sub, newLeft } : null;
  return { kind: 'review', count: queue.reviews(b, now).length, then };
}

const courseOf = (b: Board, q: Question) => b.course(q.course)!;

function aheadCount(b: Board, queue: Queue, now: number): number {
  return queue.scope.filter((q) => {
    const m = b.memory(q);
    return !!m?.learning && m.due <= now + LEARN_AHEAD;
  }).length;
}

function done(b: Board, queue: Queue, now: number): StudyNext {
  const start = dayStart(now);
  let next: number | null = null;
  let reviewsToday = 0;
  let newToday = 0;
  // the modules included in daily study alone, as every count on the overview
  for (const q of queue.scope) {
    const due = b.memory(q)?.due;
    if (due != null && due > now && (next === null || due < next)) next = due;
    const h = b.attempts(q);
    if (!h.length || !h.some((a) => a.t >= start && a.t <= now)) continue;
    if (h[0].t >= start) newToday++;
    else reviewsToday++;
  }
  return {
    kind: 'done',
    next,
    reviewsToday,
    newToday,
    raise: queue.blockedByLimit(b, now),
  };
}

/** The hero's words, and its act: open the queue, raise today's limit, or none. */
export interface StudyHero {
  label: string;
  title: string;
  note: string | null;
  press: string | null;
  act: 'queue' | 'raise' | null;
}

const MINUTE = 60_000;
const DAY = 86_400_000;

/** When the next review falls: minutes or hours today, since a step returns within minutes, else days. */
export function reviewWhen(next: number, now: number): string {
  const today = dayStart(now);
  if (next < today + DAY) {
    const minutes = Math.max(1, Math.ceil((next - now) / MINUTE));
    if (minutes < 60) return `in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
    const hours = Math.round(minutes / 60);
    return `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const days = Math.round((dayStart(next) - today) / DAY);
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

export function studyHero(pick: StudyNext, o: { acted: boolean; perDay: number; now: number }): StudyHero {
  const label = o.acted ? STUDY_NEXT : START_HERE;
  const go = continueLabel(o.acted);
  const sub = (c: Course, s: string) => subTitle(c, s);
  switch (pick.kind) {
    case 'review': {
      const then = pick.then && thenNew(pick.then.newLeft, sub(pick.then.c, pick.then.sub), pick.then.c.title);
      return {
        label, title: reviewTitle(pick.count), note: [REVIEW_NOTE, then].filter(Boolean).join(' '),
        press: START_THE_REVIEW, act: 'queue',
      };
    }
    case 'ahead':
      return { label, title: reviewTitle(pick.count), note: AHEAD_NOTE, press: START_THE_REVIEW, act: 'queue' };
    case 'lesson':
      return { label, title: sub(pick.c, pick.sub), note: lessonFirst(pick.minutes, pick.newLeft), press: go, act: 'queue' };
    case 'new':
      return o.acted
        ? { label, title: sub(pick.c, pick.sub), note: newLeftIn(pick.newLeft, pick.c.title), press: go, act: 'queue' }
        : {
            label, title: moduleTopic(pick.c.title, topicTitle(pick.c, pick.topic)),
            note: startingWith(o.perDay, sub(pick.c, pick.sub)), press: go, act: 'queue',
          };
    case 'baseline':
      return {
        label, title: moduleTopic(pick.c.title, topicTitle(pick.c, pick.topic)),
        note: baselineFirst(pick.questions, pick.newLeft), press: go, act: 'queue',
      };
    case 'placement':
      return {
        label, title: moduleTopic(pick.c.title, topicTitle(pick.c, pick.topic)),
        note: placementFirst(pick.newLeft), press: go, act: 'queue',
      };
    case 'delayed':
      return {
        label, title: delayedTitle(topicTitle(pick.c, pick.topic)),
        note: delayedFirst(pick.questions, takenOn(pick.since)), press: BASELINE_TAKE, act: 'queue',
      };
    case 'done':
      return {
        label: DONE_FOR_TODAY,
        title: pick.next === null ? NOTHING_DUE : nextReview(reviewWhen(pick.next, o.now)),
        note: doneToday(pick.reviewsToday, pick.newToday),
        press: pick.raise ? addNew(NEW_STEP) : null,
        act: pick.raise ? 'raise' : null,
      };
  }
}
