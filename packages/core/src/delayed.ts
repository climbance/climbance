import { moduleTopicTitle, qkey, topicKey, type Catalog } from './courses';
import type { ExamPlan } from './exam';
import type { Queue } from './queue';
import { parseTime, type Board } from './schedule';
import { shuffle, type Rng } from './select';
import type { Course, Question, SessionRecord } from './types';
import { DELAYED_KICKER, delayedNote } from './words/queue';

// `core-package/knowledge/baseline-tests.md`
export const DELAYED_AFTER_DAYS = 28;
const DAY = 86_400_000;

/** The delayed test a queue offers at its start, four weeks after a topic's baseline test. */
export interface DelayedItem {
  kind: 'delayed';
  course: Course;
  topic: string;
  level: number;
  since: string; // when the baseline test was taken
}

export interface DelayedOffer {
  item: DelayedItem;
  questions: Question[];
}

/** The oldest baseline test taken four weeks ago or more whose topic has no delayed test yet. */
export function delayedDue(
  catalog: Catalog,
  sessions: readonly SessionRecord[],
  now: number,
  inScope: (item: DelayedItem) => boolean = () => true,
): DelayedItem | null {
  const delayed = new Set(
    sessions.filter((s) => s.mode === 'delayed' && s.course && s.topic).map((s) => topicKey(s.course!, s.topic!)),
  );
  const due = sessions
    // a skip answered nothing, so its topic gets no delayed test
    .filter((s) => s.mode === 'baseline' && s.n > 0 && s.course && s.topic && s.level !== undefined)
    .filter((s) => !delayed.has(topicKey(s.course!, s.topic!)))
    .filter((s) => now >= parseTime(s.t) + DELAYED_AFTER_DAYS * DAY)
    .sort((a, b) => parseTime(a.t) - parseTime(b.t));
  for (const s of due) {
    const course = catalog.courses.find((c) => c.slug === s.course);
    if (!course) continue;
    const item: DelayedItem = { kind: 'delayed', course, topic: s.topic!, level: s.level!, since: s.t };
    if (inScope(item)) return item;
  }
  return null;
}

/** A delayed test keeps its full baseline sample. Strict focus can offer it separately. */
export function delayedOffer(
  b: Board, queue: Queue, sessions: readonly SessionRecord[], now: number, outside = false,
): DelayedOffer | null {
  if (!sessions.length || !b.baselineAsked.size || (queue.kind !== 'mix' && queue.kind !== 'focus')) return null;
  if (outside && !queue.strict) return null;
  const scope = new Set(queue.scope.map(qkey));
  const served = b.served;
  let questions: Question[] = [];
  const item = delayedDue(b.catalog, sessions, now, (test) => {
    if (b.catalog.foundations && test.level !== 0) return false;
    if (!served.includes(test.course)) return false;
    const sample = baselineSample(b.catalog, test, b.baselineAsked);
    if (!sample.length) return false;
    const eligible = b.isCore(sample[0]) ||
      !!queue.newScope?.some((q) => q.course === test.course.slug && q.topic === test.topic);
    if (!eligible) return false;
    const inside = sample.every((q) => scope.has(qkey(q)));
    if (queue.strict && (outside ? inside : !inside)) return false;
    questions = sample;
    return true;
  });
  return item ? { item, questions } : null;
}

function baselineSample(catalog: Catalog, item: DelayedItem, asked: ReadonlySet<string>): Question[] {
  return catalog.questions.filter(
    (q) => q.course === item.course.slug && q.topic === item.topic && asked.has(qkey(q)),
  );
}

/** The baseline test's questions, read from its answers, asked again in a new order. */
export function delayedPlan(
  offer: DelayedOffer,
  rng: Rng = Math.random,
): ExamPlan {
  const { item, questions } = offer;
  return {
    mode: 'delayed',
    questions: shuffle(questions, rng),
    test: { measure: 'delayed', course: item.course.slug, topic: item.topic, level: item.level },
  };
}

/** The stop a queue shows for the delayed test: the topic, and when the baseline was taken. */
export function delayedStop(item: DelayedItem, size: number): { kicker: string; title: string; note: string } {
  return {
    kicker: DELAYED_KICKER,
    title: moduleTopicTitle(item.course, item.topic),
    note: delayedNote(size, item.since.slice(0, 10)),
  };
}
