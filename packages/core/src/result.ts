import { LETTERS } from './courses';
import { headings } from './lessontext';
import type { CardFields } from './records';
import { answerKey, block } from './reply';
import { mermaidSource } from './diagram';
import { flawHead, flawMeasured, flawWitness } from './flaw';
import { metricRankings } from './metric';
import { traceHead, traceWitness } from './trace';
import { traceStep } from './words/trace';
import { OPTION_CORRECT, OPTION_PICKED } from './words/queue';
import { FLAW_CALLED_CLEAN, flawTappedLine } from './words/flaw';
import { isTable } from './table';
import type { Course, DrillFields, Estimate, Grade, Question } from './types';

/** One answered question as a result screen shows it, on either client. */
export interface Result {
  q: Question;
  correct: boolean;
  guess: boolean;
  order: number[]; // displayed position -> choice index
  picked: number[]; // displayed positions
  reply: string;
  grade?: Grade;
  card?: CardFields;
  drill?: DrillFields; // a drill's raw answer, which its record keeps
}

/** The learner's own reply, as a missed exam question repeats it. */
export function youLine(r: Result): string {
  const tapped = r.drill?.tapped;
  const you = r.q.trace
    ? tapped === undefined
      ? ''
      : traceStep(tapped)
    : r.q.judge
    ? tapped === undefined
      ? FLAW_CALLED_CLEAN
      : flawTappedLine(tapped)
    : r.q.format === 'short' || r.q.format === 'estimate'
      ? r.reply
      : [...r.picked]
          .sort((a, b) => a - b)
          .map((p) => LETTERS[p])
          .join('');
  return `You: ${you}${r.guess ? ' (guess)' : ''}`;
}

/** An answered option's mark: the correct one passed, a wrong pick wrong. */
export type OptionMark = { tone: 'passed' | 'wrong'; label: string } | null;

/** Each displayed option's mark once answered, so a wrong pick shows the correct option too. */
export function optionMarks(r: Result): OptionMark[] {
  return r.order.map((i, pos) =>
    r.q.answer.includes(i)
      ? { tone: 'passed', label: OPTION_CORRECT }
      : r.picked.includes(pos)
        ? { tone: 'wrong', label: OPTION_PICKED }
        : null,
  );
}

export interface VerdictView {
  // null on an open question, which the user graded: no verdict is the engine's
  head: { correct: boolean; text: string } | null;
  explain: string;
  note: string;
  misconceptions: string[]; // one line per wrong pick that embodies one, in displayed order
  measured?: { label: string; items: string[] } | null; // a prompt drill's counts per model, drawn as a list
}

export function verdictView(r: Result): VerdictView {
  const q = r.q;
  const explain = q.explain ? block(q.explain) : '';
  if (q.format === 'card') return { head: null, explain, note: '', misconceptions: [] };
  if (q.estimate) return estimateVerdict(r, q.estimate, explain);
  if (q.metric) return metricVerdict(r, explain);
  if (q.trace) {
    const note = r.correct && r.guess ? 'Guessed: not counted as passed; it will come back.' : '';
    return { head: traceHead(r), explain: [traceWitness(q).join('\n'), explain].filter(Boolean).join('\n\n'), note, misconceptions: [] };
  }
  if (q.judge) {
    const note = r.correct && r.guess ? 'Guessed: not counted as passed; it will come back.' : '';
    return {
      head: flawHead(r),
      explain: [flawWitness(q).join('\n'), explain].filter(Boolean).join('\n\n'),
      note,
      misconceptions: [],
      measured: flawMeasured(q),
    };
  }
  const key = q.format === 'short' ? q.accept[0] : answerKey(q, r.order);
  const note =
    r.correct && r.guess
      ? 'Guessed: not counted as passed; it will come back.'
      : !r.correct && !r.guess
        ? 'Confidently wrong: a misconception. Details are worth it here.'
        : '';
  const misconceptions =
    q.format === 'choice'
      ? [...r.picked]
          .sort((a, b) => a - b)
          .filter((pos) => !q.answer.includes(r.order[pos]) && q.misconceptions[r.order[pos]])
          .map((pos) => `${LETTERS[pos]} assumes: ${block(q.misconceptions[r.order[pos]])}`)
      : [];
  return {
    head: { correct: r.correct, text: r.correct ? '✓ Correct.' : `✗ Answer: ${key}.` },
    explain,
    note,
    misconceptions,
  };
}

/** An estimate's verdict: the key in its unit, and the working that computed it before the explanation. */
function estimateVerdict(r: Result, e: Estimate, explain: string): VerdictView {
  const key = `${shownNumber(e.computed)} ${e.unit}`;
  const text = r.correct ? `✓ Within ×${e.factor} of ${key}.` : `✗ Answer: ${key}, within ×${e.factor}.`;
  const note = r.correct && r.guess ? 'Guessed: not counted as passed; it will come back.' : '';
  return { head: { correct: r.correct, text }, explain: [...e.working, explain].filter(Boolean).join('\n\n'), note, misconceptions: [] };
}

/** A pick-the-metric verdict: the candidate's letter, then each candidate's ranking before the explanation. */
function metricVerdict(r: Result, explain: string): VerdictView {
  const key = answerKey(r.q, r.order);
  const note = r.correct && r.guess ? 'Guessed: not counted as passed; it will come back.' : '';
  const text = r.correct ? '✓ Correct.' : `✗ Answer: ${key}.`;
  return { head: { correct: r.correct, text }, explain: [metricRankings(r.q, r.order).join('\n'), explain].filter(Boolean).join('\n\n'), note, misconceptions: [] };
}

/** The numbers an estimate accepts, as the learner's answer section reads them. */
export const estimateRange = (e: Estimate) =>
  `${shownNumber(e.computed / e.factor)} to ${shownNumber(e.computed * e.factor)} ${e.unit}`;

/** Three significant figures, which an estimate to an order never needs more of. */
export const shownNumber = (n: number) => String(Number(n.toPrecision(3)));

/** One row of the learner's answer: a ✓, a ✗ or a · mark, a label, and what explains it. */
export interface AnswerRow {
  key: string;
  ok: boolean;
  mark: string;
  label: string;
  note: string;
  yours: boolean; // the learner picked it, or fell into it
}

export type YourAnswer = { kind: 'rows'; rows: AnswerRow[] } | { kind: 'short'; you: string; accepted: string } | null;

/** The "Your answer" section: each option's why, a typed reply, or an open question's ticks. */
export function yourAnswer(r: Result): YourAnswer {
  const q = r.q;
  const row = (key: string, ok: boolean, label: string, note = '', yours = false, mark?: string): AnswerRow => ({
    key,
    ok,
    mark: mark ?? (ok ? '✓' : '✗'),
    label,
    note: note ? block(note) : '',
    yours,
  });
  if (q.format === 'choice' && q.why.length) {
    const rows = r.order.map((i, pos) =>
      row(`o${pos}`, q.answer.includes(i), `${LETTERS[pos]}) ${q.why[i] ?? ''}`, '', r.picked.includes(pos)),
    );
    return { kind: 'rows', rows };
  }
  if (q.format === 'short') return { kind: 'short', you: r.reply, accepted: q.accept.join(', ') };
  if (q.estimate) return { kind: 'short', you: r.reply, accepted: estimateRange(q.estimate) };
  if (q.format === 'card' && r.card) {
    const missed = new Set(r.card.missed ?? []);
    const fell = new Set(r.card.traps ?? []);
    const points = q.key.map((point, i) => row(`k${i}`, !missed.has(i), `${i + 1}. ${block(point)}`, q.keyDetail[i]));
    // the traps fallen into lead, so the misconception reads first
    const traps = [...q.traps.keys()]
      .sort((a, b) => Number(fell.has(b)) - Number(fell.has(a)))
      .map((i) =>
        row(
          `t${i}`,
          !fell.has(i),
          `${'abc'[i]}) ${block(q.traps[i])}`,
          q.trapsDetail[i],
          fell.has(i),
          fell.has(i) ? '✗' : '·',
        ),
      );
    return { kind: 'rows', rows: [...points, ...traps] };
  }
  return null;
}

/**
 * One section of a question's detail. Code reads in monospace, and a diagram
 * never wraps, but a diagram that is a markdown table reads as one, and a
 * Mermaid source reads as the seed's drawing.
 */
export type DetailSection =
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

export interface LessonLink {
  course: string;
  slug: string;
  anchor: string; // a section of the lesson, or '' for its start
  label: string;
  read: boolean;
}

/**
 * Where a question is taught: its own lesson, to the section it names, or
 * otherwise the lessons teaching its subtopic at its level. `done` holds the
 * read lessons as `course:lesson`.
 */
export function taughtBy(q: Question, c: Course | undefined, done?: ReadonlySet<string>): LessonLink[] {
  const graph = c?.graph;
  if (!graph) return [];
  const [slug, anchor = ''] = q.lesson.split('#');
  const own = q.lesson ? graph.lesson(slug) : undefined;
  if (own) {
    const part = anchor ? headings(c.lessonBodies[slug] ?? '')[anchor] : undefined;
    const read = isRead(own.slug);
    return [
      {
        course: q.course,
        slug: own.slug,
        anchor,
        label: `📖 Learn this: ${own.title}${part ? ` › ${part}` : ''}${read ? READ : ''}`,
        read,
      },
    ];
  }
  return graph.teaching(q.sub, q.level).map((x) => {
    const read = isRead(x.slug);
    return { course: q.course, slug: x.slug, anchor: '', label: `From lesson: ${x.title}${read ? READ : ''}`, read };
  });

  function isRead(slug: string): boolean {
    return !!done?.has(`${q.course}:${slug}`);
  }
}

// as a lesson's note says it: `lessonNote`
const READ = ' · read';
