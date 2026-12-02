// what the knowledge screens say about the module, for every platform: a
// platform changes the look alone, and reads each sentence from here
import { subTitle, topicTitle } from '../courses';
import { counted } from '../screens';
import type { Course } from '../types';

// a module's page
export const MODULE_MISSING = 'No module of that name is open: it may be archived.';
export const MODULE_START = 'Start';
export const MODULE_FOCUS_HERE = 'Focus here';
export const MODULE_FOCUS = 'Focus';
export const MODULE_FOCUSED = 'Focused';
export const MODULE_PAUSE = 'Pause';
export const MODULE_RESUME = 'Resume';
export const MODULE_ARCHIVE = 'Archive';
export const MODULE_GROUPS_TAB = 'Topics';
export const MODULE_MAP_TAB = 'Map';
export const MODULE_OPTIONAL_TOPICS = 'Optional topics';
export function moduleMeta(topics: number, due: number, paused: boolean): string {
  return `${counted(topics, 'topic')} · ${due} due · ${paused ? 'paused' : 'active'}`;
}

export const focusOn = (name: string) => `Focus on ${name}`;


// the archive dialog
export const archiveTitle = (title: string) => `Archive ${title}?`;
export const ARCHIVE_BODY =
  'An archived module leaves the home and every queue. Its answers stay, and restoring it loses nothing.';
export const ARCHIVE_KEEP = 'Keep it';

// the map tab
export const MAP_LESSONS = 'Lessons';
export const MAP_FIT = 'Fit the map';
export const MAP_READ = 'Read';

export const lessonNode = (state: string) => `lesson · ${state}`;
export const lessonPanelSub = (state: string) => `Lesson · ${state}`;

// the start sheet
export const START_KIND = 'Kind';
export const START_ALL = 'All';
export const START_ONLY_REVIEWS = 'Only reviews';
export const START_NOTE = 'A queue over what these choices leave. The focus stays where it is.';
export const START_NOTHING = 'Nothing ready here';

export function startTitle(c: Course, scope: { topic?: string | null; sub?: string | null }): string {
  return scope.sub ? subTitle(c, scope.sub) : scope.topic ? topicTitle(c, scope.topic) : c.title;
}

// the certifications page and a certification's conditions
export const CERTS_TITLE = 'Certifications';
export const CERTS_NONE = 'No module carries certifications yet.';
export const CERT_TO_COVER = 'To cover';
export const CERT_START = 'Start';
export const CERT_TAKE_EXAM = 'Take exam';
export const CERT_FOCUS = 'Focus here';
export const CERT_UNFOCUS = 'Clear focus';

// the line under a module's title: what its questions hold now and soon
export const moduleSummary = (s: { retained: number; weak: number; soon: number }) =>
  `${s.retained} retained · ${s.weak} weak · ${s.soon} more due within 7 days`;
