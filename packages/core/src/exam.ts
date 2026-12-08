import { moduleTopicTitle, topicTitle } from './courses';
import { selectExam } from './modes';
import { makeAttempt } from './records';
import { validSetting } from './settings';
import { skippedResult, type Result } from './result';
import type { Board } from './schedule';
import type { Rng } from './select';
import type { AttemptRecord, Course, Measure, Question } from './types';
import {
  BASELINE_NAME,
  DELAYED_NAME,
  TEST,
  TEST_CORRECT,
  TEST_SKIPPED,
  TEST_UNANSWERED,
  TEST_WRONG,
  testAll,
  testAt,
  testBarTitle,
  testComeBack,
  testReview,
  testScore,
  testTaken,
} from './words/queue';

/** An exam as the page runs it: a fixed sample. */
export interface ExamPlan {
  mode: string; // `exam-L<level>`: the stint's mode
  questions: Question[];
  // a test: its answers carry the measure, and its stint the topic and the level
  test?: { measure: Measure; course: string; topic: string; level: number };
}

/** A level exam samples one module's open groups at the chosen level. */
export function levelExam(b: Board, level: number, n: number, rng: Rng = Math.random): ExamPlan {
  return { mode: `exam-L${level}`, questions: selectExam(b, level, n, rng) };
}

// the preset sizes a test offers beside the module's whole pool
const TEST_PRESETS = [10, 20, 40];

/** A size the start dialog offers: a preset the open questions fill, then all of them. */
export interface TestSize {
  n: number;
  label: string;
}

export function testSizes(open: number): TestSize[] {
  if (!open) return [];
  return [...TEST_PRESETS.filter((n) => n < open).map((n) => ({ n, label: String(n) })), { n: open, label: testAll(open) }];
}

/** The size the dialog opens on: the stored one where offered, else the largest offered under it, else the first. */
export function testSizeFrom(sizes: TestSize[], stored: number): number | null {
  if (!sizes.length) return null;
  const all = sizes[sizes.length - 1].n;
  if (stored >= all) return all;
  const under = sizes.filter((s) => s.n <= stored);
  return (under.length ? under[under.length - 1] : sizes[0]).n;
}

/** The size to store when the test starts, where it is valid and differs from the standing one. */
export function sizeToSave(n: number, stored: number): number | null {
  return validSetting('exam_size', n) && n !== stored ? n : null;
}

/** One topic's share of a test, as the results list it. */
export interface TopicScore {
  course: string;
  topic: string;
  title: string;
  score: number;
  n: number;
}

/**
 * What a test leaves once it ends. Every question it asked counts: a skipped
 * one and an unanswered one count as missed. `core-package/knowledge/exams.md`
 */
export interface ExamOutcome {
  score: number;
  n: number;
  wrong: number;
  skipped: number; // passed over with Skip
  unanswered: number; // left when the test ended early
  byTopic: TopicScore[]; // weakest first
  missed: Result[]; // in the order asked, an unanswered question as a skip
  attempts: AttemptRecord[]; // every answer and skip; nothing for an unanswered question
}

export function examOutcome(plan: ExamPlan, results: Result[], t: string, courses: Course[]): ExamOutcome {
  const left = plan.questions.slice(results.length).map((q) => skippedResult(q, q.choices.map((_, i) => i)));
  const all = [...results, ...left];
  const topics = new Map<string, TopicScore>();
  for (const r of all) {
    const key = `${r.q.course}/${r.q.topic}`;
    const c = courses.find((x) => x.slug === r.q.course);
    // a test's summary names the module too, as its stop does
    const title = plan.test ? moduleTopicTitle(c, r.q.topic) : topicTitle(c, r.q.topic);
    const e = topics.get(key) ?? { course: r.q.course, topic: r.q.topic, title, score: 0, n: 0 };
    e.score += r.correct ? 1 : 0;
    e.n += 1;
    topics.set(key, e);
  }
  const share = (e: TopicScore) => e.score / e.n;
  return {
    score: all.filter((r) => r.correct).length,
    n: all.length,
    wrong: all.filter((r) => !r.correct && !r.skipped).length,
    skipped: results.filter((r) => r.skipped).length,
    unanswered: left.length,
    byTopic: [...topics.values()].sort((a, b) => share(a) - share(b) || b.n - a.n || a.title.localeCompare(b.title)),
    missed: all.filter((r) => !r.correct),
    // a test stores its answers together at its end, at one moment
    attempts: results.map((r) =>
      makeAttempt(t, r.q.course, r.q.id, r.correct, r.guess, undefined, undefined, plan.test?.measure),
    ),
  };
}

/** A running test's bar: its name and scope, and the question it is on. */
export function testBar(plan: ExamPlan, courses: Course[], module: string, index: number) {
  return { title: testBarTitle(testName(plan), testScope(plan, courses, module)), at: testAt(index + 1, plan.questions.length) };
}

const testName = (plan: ExamPlan) =>
  plan.test?.measure === 'baseline' ? BASELINE_NAME : plan.test?.measure === 'delayed' ? DELAYED_NAME : TEST;

function testScope(plan: ExamPlan, courses: Course[], module: string): string {
  if (!plan.test) return module;
  return moduleTopicTitle(courses.find((c) => c.slug === plan.test!.course), plan.test.topic);
}

/** A test's results: the score once, what to do next, and the counts beside them. */
export function testResults(out: ExamOutcome, plan: ExamPlan) {
  // a baseline or a delayed test's answers carry a measure, which the schedule skips
  const scheduled = !plan.test;
  return {
    title: testScore(out.score, out.n),
    note: testTaken(testName(plan), out.n),
    review: out.missed.length ? testReview(out.missed.length) : null,
    comeBack: scheduled ? testComeBack(out.wrong, out.skipped, out.unanswered) : '',
    // a zero row is left out, but Correct always shows
    counts: [
      { label: TEST_CORRECT, value: out.score },
      { label: TEST_WRONG, value: out.wrong },
      { label: TEST_SKIPPED, value: out.skipped },
      { label: TEST_UNANSWERED, value: out.unanswered },
    ].filter((row, i) => i === 0 || row.value > 0),
  };
}
