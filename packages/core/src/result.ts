import { subTitle } from './courses';
import { headings, minutesOf } from './lessontext';
import type { CardFields } from './records';
import { block } from './reply';
import { mermaidSource } from './diagram';
import {
  COMMON_MISCONCEPTIONS,
  FEEDBACK_CORRECT,
  FEEDBACK_GUESS,
  FEEDBACK_YOURS,
  lessonIn,
  mistakeBehind,
  OTHER_MISCONCEPTIONS,
} from './words/queue';
import { isTable } from './table';
import type { Lesson } from './graph';
import type { Course, Grade, Question } from './types';

/** One answered question as a result screen shows it. */
export interface Result {
  q: Question;
  correct: boolean;
  guess: boolean;
  order: number[]; // displayed position -> choice index
  picked: number[]; // displayed positions
  reply: string;
  grade?: Grade;
  card?: CardFields;
  skipped?: true; // a test's question passed over, or left unanswered at its end
}

/** A test's question passed over: no pick, stored as a wrong answer. */
export function skippedResult(q: Question, order: number[]): Result {
  return { q, correct: false, guess: false, order, picked: [], reply: '', skipped: true };
}

/** One row of an open question's answer: a ✓, a ✗ or a · mark, a label, and what explains it. */
export interface AnswerRow {
  key: string;
  ok: boolean;
  mark: string;
  label: string;
  note: string;
  yours: boolean; // the learner picked it, or fell into it
}

/** An open question's ticks read back: the points missed, and the traps fallen into first. */
function cardRows(q: Question, card: CardFields): AnswerRow[] {
  const missed = new Set(card.missed ?? []);
  const fell = new Set(card.traps ?? []);
  const row = (key: string, ok: boolean, label: string, note = '', yours = false, mark?: string): AnswerRow => ({
    key,
    ok,
    mark: mark ?? (ok ? '✓' : '✗'),
    label,
    note: note ? block(note) : '',
    yours,
  });
  const points = q.key.map((point, i) => row(`k${i}`, !missed.has(i), `${i + 1}. ${block(point)}`, q.keyDetail[i]));
  // the traps fallen into lead, so the misconception reads first
  const traps = [...q.traps.keys()]
    .sort((a, b) => Number(fell.has(b)) - Number(fell.has(a)))
    .map((i) =>
      row(`t${i}`, !fell.has(i), `${'abc'[i]}) ${block(q.traps[i])}`, q.trapsDetail[i], fell.has(i), fell.has(i) ? '✗' : '·'),
    );
  return [...points, ...traps];
}

/**
 * One section of a question's detail. Code reads in monospace, and a diagram
 * never wraps, but a diagram that is a markdown table reads as one, and a
 * Mermaid source reads as the seed's drawing.
 */
type DetailSection =
  | { title: 'Diagram' | 'Example'; code: string; wrap: boolean }
  | { title: 'Diagram'; table: string }
  | { title: 'Diagram'; mermaid: string }
  | { title: 'How it works' | 'Versions'; text: string }
  | { title: 'Pitfalls'; items: string[] };

/** The detail's sections in reading order, each present only where the question carries it. */
export function detailSections(q: Question): DetailSection[] {
  const d = q.detail;
  if (!d) return [];
  const out: DetailSection[] = [];
  const mermaid = d.diagram ? mermaidSource(d.diagram) : null;
  if (mermaid) out.push({ title: 'Diagram', mermaid });
  else if (d.diagram)
    out.push(isTable(d.diagram) ? { title: 'Diagram', table: d.diagram } : { title: 'Diagram', code: d.diagram, wrap: false });
  if (d.mechanism) out.push({ title: 'How it works', text: block(d.mechanism) });
  if (d.example) out.push({ title: 'Example', code: d.example, wrap: true });
  if (d.pitfalls.length) out.push({ title: 'Pitfalls', items: d.pitfalls.map(block) });
  if (d.versions) out.push({ title: 'Versions', text: block(d.versions) });
  return out;
}

/** One option as feedback reads it: its own explanation, its verdict and, on a wrong pick, the belief behind it. */
export interface FeedbackOption {
  n: number; // the displayed position from 1, as its key
  text: string;
  why: string;
  tone: 'passed' | 'wrong' | null;
  label: string;
  mistake: string;
}

/** The lesson teaching a question, as the panel under its feedback names it. */
export interface FeedbackLesson {
  course: string;
  slug: string;
  anchor: string; // a section of the lesson, or '' for its start
  title: string;
  note: string;
  read: boolean;
}

/**
 * An answered question's feedback, one layout for the queue and a test's
 * review: `web-app/pages/knowledge/queue/`. Each field is empty where the
 * question carries nothing for it.
 */
export interface FeedbackView {
  options: FeedbackOption[];
  reply: { you: string; accepted: string; correct: boolean } | null; // a typed reply
  rows: AnswerRow[]; // an open question's points and traps
  explain: string; // only where no option carries its own explanation
  note: string;
  sections: DetailSection[];
  mistakes: string[]; // the pitfalls not already shown under an option
  mistakesTitle: string;
  lessons: FeedbackLesson[];
}

export function feedbackView(r: Result, c: Course | undefined, done?: ReadonlySet<string>): FeedbackView {
  const q = r.q;
  const options =
    q.format === 'choice'
      ? r.order.map((i, pos): FeedbackOption => {
          const right = q.answer.includes(i);
          const yours = r.picked.includes(pos);
          const wrong = yours && !right;
          return {
            n: pos + 1,
            text: q.choices[i],
            why: q.why[i] ? block(q.why[i]) : '',
            tone: right ? 'passed' : wrong ? 'wrong' : null,
            label: right ? FEEDBACK_CORRECT : wrong ? FEEDBACK_YOURS : '',
            mistake: wrong && q.misconceptions[i] ? block(q.misconceptions[i]) : '',
          };
        })
      : [];
  const shown = new Set(options.map((o) => o.mistake).filter(Boolean));
  const why = options.some((o) => o.why);
  return {
    options: options.map((o) => ({ ...o, mistake: o.mistake && mistakeBehind(o.mistake) })),
    reply: q.format === 'short' ? { you: r.reply, accepted: q.accept.join(', '), correct: r.correct } : null,
    rows: q.format === 'card' && r.card ? cardRows(q, r.card) : [],
    explain: !why && q.explain ? block(q.explain) : '',
    note: r.correct && r.guess ? FEEDBACK_GUESS : '',
    sections: detailSections(q).filter((x) => x.title !== 'Pitfalls'),
    mistakes: (q.detail?.pitfalls ?? []).map(block).filter((m) => !shown.has(m)),
    mistakesTitle: shown.size ? OTHER_MISCONCEPTIONS : COMMON_MISCONCEPTIONS,
    lessons: taughtBy(q, c, done),
  };
}

/**
 * Where a question is taught: its own lesson, to the section it names, or
 * otherwise the lessons teaching its subtopic at its level. `done` holds the
 * read lessons as `course:lesson`.
 */
export function taughtBy(q: Question, c: Course | undefined, done?: ReadonlySet<string>): FeedbackLesson[] {
  const graph = c?.graph;
  if (!c || !graph) return [];
  const [slug, anchor = ''] = q.lesson.split('#');
  const own = q.lesson ? graph.lesson(slug) : undefined;
  const panel = (x: Lesson, at: string, part?: string): FeedbackLesson => {
    const body = c.lessonBodies[x.slug];
    const read = !!done?.has(`${q.course}:${x.slug}`);
    return {
      course: q.course,
      slug: x.slug,
      anchor: at,
      title: part ? `${x.title} › ${part}` : x.title,
      note: lessonIn(subTitle(c, q.sub), body ? minutesOf(x, body) : 0, read),
      read,
    };
  };
  if (own) return [panel(own, anchor, anchor ? headings(c.lessonBodies[slug] ?? '')[anchor] : undefined)];
  return graph.teaching(q.sub, q.level).map((x) => panel(x, ''));
}
