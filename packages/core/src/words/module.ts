// what the knowledge screens say about the module, for every platform: a
// platform changes the look alone, and reads each sentence from here
import { subTitle, topicTitle } from '../courses';
import { counted } from '../screens';
import type { Course } from '../types';

// a module's page
export const MODULE_MISSING = 'This module is unavailable.';
export const STUDY_MODULE = 'Study this module';
export const QUIZ_YOURSELF = 'Quiz yourself';
export const STUDY_TOPIC = 'Study this topic';
export const INCLUDE_IN_DAILY_STUDY = 'Include in daily study';
export const MODULE_GROUPS_TAB = 'Topics';
export const MODULE_MAP_TAB = 'Map';
export const MODULE_OPTIONAL_TOPICS = 'Optional topics';
export function moduleMeta(topics: number, due: number, paused: boolean): string {
  return `${counted(topics, 'topic')} · ${due} due · ${paused ? 'paused' : 'active'}`;
}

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
