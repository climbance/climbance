import { levelName, subTitle, topicTitle } from './courses';
import { foundationsProgress } from './foundations';
import type { Board } from './schedule';
import type { Course, Group, Question, Rules } from './types';

// what a screen says: the web app adds the look alone

type NextUp = NonNullable<ReturnType<Board['nextUp']>>;

/** "Topic › Sub · Level", or "Sub · Level" where the topic is named already. */
export function groupLabel(
  c: Course | undefined,
  rules: Rules,
  g: Pick<Group, 'topic' | 'sub' | 'level'>,
  withTopic = true,
): string {
  const where = withTopic ? `${topicTitle(c, g.topic)} › ${subTitle(c, g.sub)}` : subTitle(c, g.sub);
  return c?.releasedLevel === 0 || Object.keys(rules.levels).length === 1
    ? where
    : `${where} · ${levelName(rules, g.level)}`;
}

// a question's state as the queue names it: an unseen question is new to the learner
const STATE_WORD: Record<string, string> = { unseen: 'New', weak: 'Weak', due: 'Due', learning: 'Learning', retained: 'Retained' };

/** The line above a question: where it sits, and in a queue its state. */
export function questionHead(c: Course | undefined, rules: Rules, q: Question, tag: string, early = false): string {
  const word = STATE_WORD[tag] ?? tag;
  const t = early ? (word ? `${word} · learning step, early` : 'Learning step, early') : word;
  return `${groupLabel(c, rules, q)}${t ? ` · ${t}` : ''}`;
}

export interface NextUpView {
  title: string;
  detail: string | null;
  accessibilityLabel: string;
  next: NextUp | null;
}

/** A module's next step on Home: the group or lesson, its progress, and how many others are open. */
export function nextUpView(b: Board, c: Course): NextUpView {
  const next = b.nextUp(c);
  if (!next) {
    const progress = b.catalog.foundations ? foundationsProgress(b, c) : null;
    const title = progress?.complete ? progress.line : progress ? 'No new questions ready' : 'All unlocked groups done';
    return {
      title,
      detail: null,
      accessibilityLabel: title,
      next: null,
    };
  }
  const g = next.group;
  const open = b.frontier(c).length;
  const detail = `${topicTitle(c, g.topic)} · ${b.nPassed(g)}/${b.groupQuestions(g).length} passed${open > 1 ? ` · ${open - 1} more open` : ''}`;
  if (next.lesson) {
    return {
      title: `Next up: read “${next.lesson.title}”`,
      detail,
      accessibilityLabel: `Next up: read the lesson ${next.lesson.title}`,
      next,
    };
  }
  const level = !b.catalog.foundations || c.releasedLevel ? ` · ${levelName(b.rules, g.level)}` : '';
  return {
    title: `Next up: ${subTitle(c, g.sub)}${level}`,
    detail,
    accessibilityLabel: `Next up: practise ${subTitle(c, g.sub)}${level.replace(' · ', ' ')}`,
    next,
  };
}

export interface QueueCounts {
  reviews: number;
  learning: number; // in a learning step and not due yet, which Continue serves early
  newLeft: number;
}

/** A count and its noun, singular for one: "1 review", "2 reviews". */
export function counted(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** What a running queue has left, its zero counts left out. */
export function queueLine(n: QueueCounts): string {
  return [
    n.reviews ? counted(n.reviews, 'review') : '',
    // a step due within minutes, which Continue serves early
    n.learning ? `${n.learning} coming back soon` : '',
    n.newLeft ? `${n.newLeft} new left today` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

const QUEUE_TITLE: Record<string, string> = { next: 'Continue', review: 'Review', drill: 'Filtered' };

/** A running queue's title, by its mode. */
export function queueTitle(mode: string): string {
  return QUEUE_TITLE[mode] ?? mode;
}

/** What a queue left once it stops: a stop the user pressed, or nothing more ready. No line over no answer. */
export function queueSummary(o: { answered: number; correct: number; introduced: number; stopped: boolean }): {
  title: string;
  line: string | null;
} {
  const accuracy = Math.round((100 * o.correct) / o.answered);
  return {
    title: o.stopped ? 'Stopped' : 'Nothing more ready',
    line: o.answered ? `Accuracy ${accuracy}% · ${o.introduced} new introduced` : null,
  };
}
