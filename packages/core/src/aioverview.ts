import type { components } from './api/schema';
import { subTitle, topicTitle } from './courses';
import { continueCounts, continuePlan, type BoardOf } from './home';
import { drillQueue, NEW_STEP, type DrillScope } from './queue';
import { aiTaskTitle, AI_TASKS_NOTE, scoreText } from './aisitting';
import { counted } from './screens';
import type { SessionRecord } from './types';
import { AI_DRILL_KINDS } from './words/kinds';

// the AI Engineering overview's next act, for both clients:
// `web-app/pages/practice/ai-overview/README.md`

type AIListedTask = components['schemas']['AIListedTask'];

export const AI_COURSE = 'ai-eng';
// the queue Review now opens: the module's weak and due questions, drills included
export const AI_REVIEW_SCOPE: DrillScope = { course: AI_COURSE, due: true };

export const AI_PRACTISE_NEXT = 'Practise next';
export const AI_TODAY = 'Today';
export const AI_BROWSE = 'Browse';
export const AI_DRILLS_NOTE = "Short checks on a model's work, answered in a queue.";
export const AI_HOLDING = 'Reading what is due';
// the phone opens a task in the browser: a task sits at the desk
export const AI_TASK_ON_WEB = 'Continue on the web';

/** What the device's copy of the log says about the `ai-eng` module. */
export interface AIKnowledge {
  reviews: number; // weak and due, with the learning steps the review queue serves early
  newLeft: number;
  blocked: boolean; // the day's limit alone leaves no new question
  newLimit: number;
  next: AINext | null;
  drills: { total: number; due: number };
}

/** The group new questions come from next, or the lesson that opens it. */
export interface AINext {
  lesson: string | null;
  title: string;
  topic: string;
  passed: number;
  total: number;
}

export type AIAct =
  | { kind: 'review' }
  | { kind: 'task'; task: AIListedTask }
  | { kind: 'lesson'; lesson: string }
  | { kind: 'questions' }
  | { kind: 'raise' }
  | { kind: 'drills' };

export interface AIOffer {
  title: string;
  note: string | null;
  act: AIAct;
  label: string;
}

export interface AIHero extends AIOffer {
  eyebrow: string;
  // tonal where stopping is fine: the day's limit reached
  tonal: boolean;
}

export interface AIOverview {
  hero: AIHero;
  then: AIOffer[];
}

export function aiKnowledge(
  board: BoardOf,
  newLimit: number,
  now: number,
  sessions: readonly SessionRecord[] = [],
  course = AI_COURSE,
): AIKnowledge | null {
  const b = board(course);
  const c = b?.courses.find((one) => one.slug === course);
  const plan = continuePlan(board, course, newLimit);
  if (!b || !c || !plan) return null;
  const review = drillQueue(b, { ...AI_REVIEW_SCOPE, course }, newLimit);
  const counts = continueCounts(plan, now, sessions);
  const up = b.nextUp(c);
  const drills = b.questions().filter((q) => q.course === course && AI_DRILL_KINDS.some((kind) => kind === q.kind));
  return {
    reviews: review.reviews(b, now).length + review.stepping(b, now).count,
    newLeft: counts.newLeft,
    blocked: counts.blocked,
    newLimit,
    next: up && {
      lesson: up.lesson?.slug ?? null,
      title: up.lesson?.title ?? subTitle(c, up.group.sub),
      topic: topicTitle(c, up.group.topic),
      passed: b.nPassed(up.group),
      total: b.groupQuestions(up.group).length,
    },
    drills: { total: drills.length, due: drills.filter((q) => b.toReview(q, now)).length },
  };
}

// opening the page starts a sitting, so only an attempt or a grading marks work begun
export const aiUnfinished = (task: AIListedTask) =>
  !task.passed && (task.open_attempts > 0 || task.best_hidden != null);

const untried = (task: AIListedTask) => !task.passed && !aiUnfinished(task);

const taskOffer = (task: AIListedTask): AIOffer => ({
  title: aiTaskTitle(task),
  note: aiUnfinished(task)
    ? task.best_hidden != null
      ? `Best ${scoreText(task.best_hidden)}, needs ${scoreText(task.bar)}`
      : 'Started, not graded yet'
    : AI_TASKS_NOTE,
  act: { kind: 'task', task },
  label: 'Continue the task',
});

const nextNote = (next: AINext) => `${next.topic} · ${next.passed}/${next.total} passed`;

const newOffer = (next: AINext): AIOffer =>
  next.lesson
    ? {
        title: next.title,
        note: nextNote(next),
        act: { kind: 'lesson', lesson: next.lesson },
        label: 'Read the lesson',
      }
    : { title: next.title, note: nextNote(next), act: { kind: 'questions' }, label: 'Start the questions' };

// a lesson in the Then list says it is read rather than answered
const thenOffer = (offer: AIOffer): AIOffer =>
  offer.act.kind === 'lesson' ? { ...offer, note: `Read next · ${offer.note}` } : offer;

/**
 * The hero and the next two acts, in one order: reviews due, an unfinished
 * task, new questions, then nothing left. `tasks` is null where the listing
 * failed or was not waited for, and no task is then offered.
 */
export function aiOverview(k: AIKnowledge, tasks: readonly AIListedTask[] | null): AIOverview {
  const unfinished = (tasks ?? []).filter(aiUnfinished);
  const fresh = k.newLeft > 0 && k.next ? newOffer(k.next) : null;
  const acts: AIOffer[] = [
    ...unfinished.map(taskOffer),
    ...(fresh ? [fresh] : []),
    ...(tasks ?? []).filter(untried).map(taskOffer),
  ];
  const pick = (hero: AIOffer): AIOverview => ({
    hero: { ...hero, eyebrow: AI_PRACTISE_NEXT, tonal: false },
    then: acts
      .filter((one) => one !== hero)
      .slice(0, 2)
      .map(thenOffer),
  });
  if (k.reviews > 0)
    return pick({
      title: `${counted(k.reviews, 'review')} due`,
      note: k.newLeft > 0 ? `${counted(k.newLeft, 'new question')} left today` : null,
      act: { kind: 'review' },
      label: 'Review now',
    });
  // acts[0] is the first unfinished task, so Then leaves it out
  if (unfinished.length) return pick(acts[0]);
  if (fresh) return pick(fresh);
  return { hero: nothingLeft(k, tasks), then: [] };
}

function nothingLeft(k: AIKnowledge, tasks: readonly AIListedTask[] | null): AIHero {
  if (k.blocked)
    return {
      eyebrow: AI_TODAY,
      title: 'Done for today',
      note: `Today's ${counted(k.newLimit, 'new question')} ${k.newLimit === 1 ? 'is' : 'are'} done.`,
      act: { kind: 'raise' },
      label: `Add ${NEW_STEP} new questions`,
      tonal: true,
    };
  const task = (tasks ?? []).find(untried);
  return {
    eyebrow: AI_TODAY,
    title: 'Nothing due today',
    note: 'No new questions are ready.',
    ...(task
      ? { act: { kind: 'task', task }, label: 'Open a task' }
      : { act: { kind: 'drills' }, label: 'Browse the drills' }),
    tonal: false,
  };
}

/** How long the hero waits for the task listing before it chooses without it. */
export const AI_TASKS_WAIT_MS = 2000;

type Waiting = { knowledge: AIKnowledge | null; tasks: 'loading' | 'settled'; waitedMs: number };

const waited = (o: Waiting) => o.tasks === 'settled' || o.waitedMs >= AI_TASKS_WAIT_MS;

/**
 * Whether the hero can be chosen now, never to change after. Reviews due
 * outrank every task, so the hero needs no listing then.
 */
export const aiChooseNow = (o: Waiting): boolean => !!o.knowledge && (o.knowledge.reviews > 0 || waited(o));

/** Whether Then and Browse can appear, all at once, so neither pushes the other. */
export const aiListNow = (o: Waiting): boolean => !!o.knowledge && waited(o);

/** The Browse section's counts: the tasks and how many passed, the drills and how many are due. */
export function aiBrowse(k: AIKnowledge | null, tasks: readonly AIListedTask[] | null) {
  return {
    tasks: tasks && [
      { value: tasks.length, label: tasks.length === 1 ? 'task' : 'tasks' },
      { value: tasks.filter((one) => one.passed).length, label: 'passed' },
    ],
    drills: k && [
      { value: k.drills.total, label: k.drills.total === 1 ? 'drill' : 'drills' },
      { value: k.drills.due, label: 'due' },
    ],
  };
}
