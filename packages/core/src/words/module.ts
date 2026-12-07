// what the knowledge screens say about the module, for every platform: a
// platform changes the look alone, and reads each sentence from here
import { subTitle, topicTitle } from '../courses';
import { counted } from '../screens';
import type { Course } from '../types';

// a module's page
export const MODULE_MISSING = 'This module is unavailable.';
export const STUDY_MODULE = 'Study this module';
export const TAKE_A_TEST = 'Take a test';
// the frozen native app's import of the same word: `native-app/README.md`
export const QUIZ_YOURSELF = TAKE_A_TEST;
export const STUDY_TOPIC = 'Study this topic';
export const INCLUDE_IN_DAILY_STUDY = 'Include in daily study';
export const MODULE_GROUPS_TAB = 'Topics';
export const MODULE_MAP_TAB = 'Map';
export const MODULE_OPTIONAL_TOPICS = 'Optional topics';
export function moduleMeta(topics: number, due: number, paused: boolean): string {
  return `${counted(topics, 'topic')} · ${due} due · ${paused ? 'paused' : 'active'}`;
}

// the module page's topic sections and subtopic rows, and its panel:
// `web-app/pages/knowledge/module/`
export const passedShare = (passed: number, total: number) => `${passed} of ${total} passed`;
export const dueShort = (n: number) => `${n} due`;
export const NEXT_TAG = 'next';
export const ALL_PASSED = 'all passed';
export const LESSON_READ = 'Lesson read';
export const LESSONS_READ = 'Lessons read';
export const QUESTIONS_ONLY = 'Questions only';
const minutesOf = (m: number) => (m ? ` · ${m} min` : '');
export const lessonToRead = (minutes: number) => `Lesson to read${minutesOf(minutes)}`;
export const lessonsToRead = (n: number, minutes: number) => `${n} lessons to read${minutesOf(minutes)}`;
export const lessonsRead = (read: number, n: number) => `${read} of ${n} lessons read`;
export const QUESTIONS_PASSED_ONE = 'question passed';
export const DUE_FOR_REVIEW = 'Due for review';
export const NEXT_HEAD = 'Next';
// written from the queues: a study serves until the learner stops, an exam is
// sampled once and scored at its end: `core-package/knowledge/queues.md`
export const STUDY_OR_TEST =
  'Studying asks one question after another and shows each answer, until you stop. ' +
  'A test is a fixed set, scored at the end.';
export const DAILY_STUDY_LINE = 'Its reviews and new questions join Continue studying on the overview.';

// a subtopic's page: its lessons inline, and its panel's way to the next
// subtopic: `web-app/pages/knowledge/subtopic/`
export const NO_LESSON = 'This subtopic has no lesson.';
export const LESSON_IS_READ = 'Read';
export const minutesRead = (n: number) => `~${n} min read`;
export const PREVIOUS_SUBTOPIC = 'Previous subtopic';
export const NEXT_SUBTOPIC = 'Next subtopic';

// the map tab
export const MAP_LESSONS = 'Lessons';
export const MAP_FIT = 'Fit the map';
export const MAP_READ = 'Read the lesson';

export const lessonNode = (state: string) => `lesson · ${state}`;
export const lessonPanelSub = (state: string) => `Lesson · ${state}`;

export function startTitle(c: Course, scope: { topic?: string | null; sub?: string | null }): string {
  return scope.sub ? subTitle(c, scope.sub) : scope.topic ? topicTitle(c, scope.topic) : c.title;
}

// the certifications page and a certification's conditions
export const CERTS_TITLE = 'Certifications';
export const CERTS_NONE = 'This module has no certifications yet.';
export const CERT_TO_COVER = 'To cover';
export const CERT_TAKE_EXAM = 'Take exam';

// the line under a module's title: what its questions hold now and soon
export const moduleSummary = (s: { retained: number; weak: number; soon: number }) =>
  `${s.retained} retained · ${s.weak} weak · ${s.soon} more due within 7 days`;
