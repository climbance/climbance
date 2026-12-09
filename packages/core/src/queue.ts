import { courseGroups, groupKey, qkey, topicKey } from './courses';
import type { Board } from './schedule';
import { ranked, type Rng } from './select';
import type { Lesson } from './graph';
import { setting, SETTING_DEFAULT, type SettingRecord } from './settings';
import type { Course, Group, Question, RaiseRecord, Status } from './types';

const DAY = 86_400_000;
export const NEW_PER_DAY = SETTING_DEFAULT.new_per_day;
export const NEW_STEP = 5; // "+5 new": a raise of today's limit, from Home or a queue
const ROLLOVER_HOUR = 4; // local time, as Anki
export const LEARN_AHEAD = 20 * 60_000;

/** Start of the learning day containing `now`: 04:00 local time (offset in minutes east of UTC). */
export function dayStart(now: number, offsetMinutes?: number): number {
  if (offsetMinutes === undefined) {
    const start = new Date(now);
    start.setHours(ROLLOVER_HOUR, 0, 0, 0);
    if (now < start.getTime()) {
      return new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1, ROLLOVER_HOUR).getTime();
    }
    return start.getTime();
  }
  const off = offsetMinutes * 60_000;
  const local = new Date(now + off);
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), ROLLOVER_HOUR) - off;
  return now >= start ? start : start - DAY;
}

/** The next local 04:00, including on a 23- or 25-hour learning day. */
export function nextDayStart(now: number): number {
  const start = new Date(dayStart(now));
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, ROLLOVER_HOUR).getTime();
}

/** The daily limit the latest setting record set; the default where none did. */
export function newPerDay(settings: readonly SettingRecord[]): number {
  return setting(settings, 'new_per_day');
}

/** The new-question limit today: the daily limit plus every raise given since the day began. */
export function todayLimit(
  settings: readonly SettingRecord[],
  raises: RaiseRecord[],
  now: number,
  offsetMinutes?: number,
): number {
  const start = dayStart(now, offsetMinutes);
  let added = 0;
  for (const r of raises) {
    const t = Date.parse(r.t);
    if (t >= start && t <= now) added += r.n;
  }
  return newPerDay(settings) + added;
}

/** Questions whose first-ever attempt, on any device, falls in today. */
export function newToday(b: Board, now: number, offsetMinutes?: number): number {
  const start = dayStart(now, offsetMinutes);
  let n = 0;
  for (const h of b.hist.values()) if (h.length && h[0].t >= start && h[0].t <= now) n++;
  return n;
}

/** A lesson served by a queue in place of a new question. */
export interface LessonItem {
  kind: 'lesson';
  course: Course;
  lesson: Lesson;
}

export const isLessonItem = (x: unknown): x is LessonItem =>
  typeof x === 'object' && x !== null && (x as LessonItem).kind === 'lesson';

type QueueKind = 'mix' | 'review' | 'drill';

interface Material {
  k: number;
  c: Course;
  group: Group;
  lesson: Lesson | null;
  unseen: Question[];
}

/**
 * Picks the next question on demand from what is ready now (`core-package/knowledge/queues.md`). The board
 * is passed on every pick, so answers recorded since the last pick are taken into account.
 */
export class Queue {
  asked = new Set<string>();
  offered = new Set<string>(); // lessons served this queue: "course:lesson"
  // topics whose new questions wait for a later run's baseline test, by `topicKey`
  withheld = new Set<string>();
  private lastWasLesson = false;
  private lastCourse = -1;

  readonly kind: QueueKind;
  readonly scope: Question[]; // reviews and learn-ahead come from here
  readonly want: Status[] | null;
  limit: number;
  readonly offsetMinutes?: number;

  constructor(
    kind: QueueKind,
    scope: Question[],
    want: Status[] | null = null,
    limit = NEW_PER_DAY,
    offsetMinutes?: number,
  ) {
    this.kind = kind;
    this.scope = scope;
    this.want = want;
    this.limit = limit;
    this.offsetMinutes = offsetMinutes;
  }

  /** Lets this queue serve `n` more new questions today, as a raise does. */
  raise(n: number) {
    this.limit += n;
  }

  newLeft(b: Board, now: number): number {
    return Math.max(0, this.limit - newToday(b, now, this.offsetMinutes));
  }

  /**
   * The unseen questions open to this queue now: in a group unlocked and not
   * done, those a lesson still holds included, since reading it serves them.
   */
  unseenOpen(b: Board): number {
    const unseen = (q: Question) => !b.attempts(q).length && !this.withholds(q);
    if (this.kind !== 'mix') return this.scope.filter(unseen).length;
    const scope = new Set(this.scope.map(qkey));
    return b.served
      .flatMap((c) => courseGroups(c, b.rules, c.topics.filter((t) => !t.optional)))
      .filter((g) => b.unlocked(g) && !b.done(g))
      .flatMap((g) => b.groupQuestions(g))
      .filter((q) => scope.has(qkey(q)) && unseen(q)).length;
  }

  private wanted(b: Board, q: Question, now: number): boolean {
    return this.want === null || this.want.includes(b.status(q, now));
  }

  reviews(b: Board, now: number): Question[] {
    return this.scope.filter((q) => b.toReview(q, now) && this.wanted(b, q, now));
  }

  /**
   * Questions in a (re)learning step that is not due yet. `reviews` leaves them out, and
   * learn ahead serves them when nothing else is ready, so a count shows them apart.
   */
  stepping(b: Board, now: number): { count: number; nextAt: number | null } {
    let count = 0;
    let nextAt = Infinity;
    for (const q of this.scope) {
      if (this.early(b, q, now) && this.wanted(b, q, now)) {
        count++;
        nextAt = Math.min(nextAt, b.memory(q)!.due);
      }
    }
    return { count, nextAt: count ? nextAt : null };
  }

  /** Whether `q` would be served before its step is due: learn ahead. */
  early(b: Board, q: Question, now: number): boolean {
    const m = b.memory(q);
    return !!m?.learning && m.due > now;
  }

  private withholds(q: Question): boolean {
    return this.withheld.size > 0 && this.withheld.has(topicKey(q.course, q.topic));
  }

  /** The next unseen question, if today's limit allows one. */
  private fresh(b: Board, now: number, rng: Rng, take: boolean): Question | null {
    if (this.kind === 'review' || this.want || !this.newLeft(b, now)) return null;
    if (this.kind !== 'mix') {
      const unseen = this.scope.filter((q) => !b.attempts(q).length && !this.withholds(q));
      const g = unseen.length ? groupKey(unseen[0]) : null;
      return b.untested(unseen.filter((q) => groupKey(q) === g))[0] ?? null;
    }
    const m = this.material(b, now, false);
    if (!m || m.lesson) return null;
    if (take) this.lastCourse = m.k;
    // a question the topic's baseline test asked comes last: `core-package/knowledge/queues.md`
    const pool = b.untested(m.unseen);
    return pool[Math.floor(rng() * pool.length)];
  }

  /**
   * Where Continue's new material comes from next: each served module's next up, the modules
   * in turn from the one after the last served, so none starves the others. A module offers
   * the lesson its next up names first, where `lessons` allows one, then the group's questions.
   */
  private material(b: Board, now: number, lessons: boolean): Material | null {
    if (this.kind !== 'mix' || !this.newLeft(b, now)) return null;
    const subs = new Set(this.scope.map((q) => `${q.course}:${q.sub}`));
    const cs = b.served;
    for (let i = 1; i <= cs.length; i++) {
      const k = (this.lastCourse + i) % cs.length;
      const c = cs[k];
      const up = b.nextUp(c);
      if (!up || !subs.has(`${c.slug}:${up.group.sub}`)) continue;
      const x = up.lesson;
      if (lessons && x && !this.offered.has(`${c.slug}:${x.slug}`)) return { k, c, group: up.group, lesson: x, unseen: [] };
      const unseen = (b.byGroup.get(groupKey(up.group)) ?? []).filter(
        (q) => !b.attempts(q).length && !b.held(q) && !this.withholds(q),
      );
      if (unseen.length) return { k, c, group: up.group, lesson: null, unseen };
    }
    return null;
  }

  /** The module, group and lesson Continue's next new material comes from, taking nothing. */
  nextMaterial(b: Board, now: number): { c: Course; group: Group; lesson: Lesson | null } | null {
    const m = this.material(b, now, true);
    return m && { c: m.c, group: m.group, lesson: m.lesson };
  }

  /** Learn ahead: the earliest (re)learning step due within 20 minutes. */
  private ahead(b: Board, now: number): Question | null {
    let best: Question | null = null;
    let bestDue = Infinity;
    for (const q of this.scope) {
      const m = b.memory(q);
      if (m?.learning && m.due <= now + LEARN_AHEAD && m.due < bestDue && this.wanted(b, q, now)) {
        best = q;
        bestDue = m.due;
      }
    }
    return best;
  }

  /**
   * The lesson a module's next up names, at the slot of a new question. The lesson leads into
   * new questions, so none is offered once today's are spent.
   */
  private lessonItem(b: Board, now: number): LessonItem | null {
    const m = this.material(b, now, true);
    return m?.lesson ? { kind: 'lesson', course: m.c, lesson: m.lesson } : null;
  }

  pick(b: Board, now: number, rng: Rng = Math.random): Question | LessonItem | null {
    const reviews = ranked(this.reviews(b, now), b, now, rng);
    // a stop right after a stop breaks the queue's flow, so a question comes
    // between two lessons wherever one is left: `content-repo/lessons.md`
    const lesson = () => {
      const item = this.lessonItem(b, now);
      if (item) this.offered.add(`${item.course.slug}:${item.lesson.slug}`);
      return item;
    };
    let q: Question | null = null;
    if (this.kind === 'drill') {
      const fresh = this.fresh(b, now, rng, true);
      const pool = fresh ? [...reviews, fresh] : reviews;
      q = ranked(pool, b, now, rng)[0] ?? null;
      if (!q && this.want === null) {
        const rest = this.scope.filter(
          (x) => ['learning', 'retained'].includes(b.status(x, now)) && !this.asked.has(qkey(x)),
        );
        q = ranked(rest, b, now, rng)[0] ?? null;
      }
    } else {
      if (!reviews.length && !this.lastWasLesson) {
        const item = lesson();
        if (item) return this.served(item);
      }
      q = reviews[0] ?? this.fresh(b, now, rng, true);
    }
    q ??= this.ahead(b, now);
    if (!q && this.lastWasLesson) {
      const item = lesson();
      if (item) return this.served(item);
    }
    if (q) {
      this.asked.add(qkey(q));
    }
    return this.served(q);
  }

  private served<T extends Question | LessonItem | null>(item: T): T {
    this.lastWasLesson = isLessonItem(item);
    return item;
  }

  /** Whether today's limit alone empties the queue: five more would let a new question in. */
  blockedByLimit(b: Board, now: number): boolean {
    return this.newLeft(b, now) === 0 && this.availability(b, now).blocked;
  }

  /** Whether this queue has anything left to serve now. */
  isEmpty(b: Board, now: number): boolean {
    return this.probe(b, now, this.limit) === null;
  }

  availability(b: Board, now: number): { empty: boolean; blocked: boolean } {
    const empty = this.isEmpty(b, now);
    const blocked = empty && this.newLeft(b, now) === 0 && this.probe(b, now, this.limit + NEW_STEP) !== null;
    return { empty, blocked };
  }

  private probe(b: Board, now: number, limit: number): Question | LessonItem | null {
    const probe = new Queue(this.kind, this.scope, this.want, limit, this.offsetMinutes);
    probe.asked = new Set(this.asked);
    probe.offered = new Set(this.offered);
    probe.withheld = new Set(this.withheld);
    probe.lastWasLesson = this.lastWasLesson;
    probe.lastCourse = this.lastCourse;
    return probe.pick(b, now, () => 0);
  }
}

/** `next`: core reviews from served courses, new questions from their frontiers. */
export function nextQueue(b: Board, limit: number): Queue {
  return new Queue('mix', b.servedGroups().flat(), null, limit);
}

export function reviewQueue(b: Board, want: Status[]): Queue {
  return new Queue('review', b.servedGroups().flat(), want);
}

export interface DrillScope {
  course: string;
  topic?: string | null;
  sub?: string | null;
  level?: number | null;
  kind?: string | null;
  weak?: boolean; // only weak
  due?: boolean; // only weak or due
}

/** The scope selected by a Study action. */
export type StartScope = Pick<DrillScope, 'course' | 'topic' | 'sub'>;

export function drillQueue(b: Board, f: DrillScope, limit: number): Queue {
  const scope = b
    .questions()
    .filter(
      (q) =>
        q.course === f.course &&
        (f.topic === q.topic || (f.topic == null && f.sub === q.sub) || b.isCore(q)) &&
        (f.topic == null || q.topic === f.topic) &&
        (f.sub == null || q.sub === f.sub) &&
        (f.level == null || q.level === f.level) &&
        (f.kind == null || q.kind === f.kind),
    );
  const want: Status[] | null = f.weak ? ['weak'] : f.due ? ['weak', 'due'] : null;
  return new Queue('drill', scope, want, limit);
}
