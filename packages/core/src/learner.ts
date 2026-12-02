import type { CertRecord } from './certs';
import { qkey, type Catalog } from './courses';
import { foundationsCatalog } from './foundations';
import { currentFocus, type Focus, type FocusRecord } from './focus';
import { learnerCatalog } from './home';
import { moduleOrder, type OrderRecord } from './order';
import { newPerDay, todayLimit } from './queue';
import { Board } from './schedule';
import { setting, type SettingRecord } from './settings';
import type { AttemptRecord, Course, LessonRecord, RaiseRecord, StatusRecord } from './types';

/** One user's log, a list per kind of record. */
export interface LearnerLog {
  attempts: AttemptRecord[];
  statuses: StatusRecord[];
  lessons: LessonRecord[];
  certs: CertRecord[];
  focuses: FocusRecord[];
  settings: SettingRecord[];
  raises: RaiseRecord[];
  orders: OrderRecord[];
}

export interface Learner {
  catalog: Catalog | null; // archived modules removed; none before the snapshot is read
  archived: Course[];
  focus: Focus | null;
  board: (only?: string | null, include?: string | null) => Board | null;
  newPerDay: number;
  examSize: number;
  /** Today's new-question limit at `now`: a raise ends at the day's rollover. */
  limitAt: (now: number) => number;
  order: string[];
  certExams: CertRecord[];
  /** Whether the device's copy holds an answer or a lesson mark: `web-app/pages/practice/board/`. */
  acted: boolean;
}

const KINDS: Record<string, keyof LearnerLog> = {
  attempt: 'attempts',
  status: 'statuses',
  lesson: 'lessons',
  cert: 'certs',
  focus: 'focuses',
  setting: 'settings',
  raise: 'raises',
  order: 'orders',
};

/** The log from sync lines, each tagged with its kind; a kind the learner reads nothing from is dropped. */
export function learnerLog(lines: readonly { kind: string; line: unknown }[]): LearnerLog {
  const log: LearnerLog = {
    attempts: [],
    statuses: [],
    lessons: [],
    certs: [],
    focuses: [],
    settings: [],
    raises: [],
    orders: [],
  };
  for (const one of lines) {
    const key = KINDS[one.kind];
    if (key) (log[key] as unknown[]).push(one.line);
  }
  return log;
}

/** The learner over the snapshot, or over none yet: the settings, the limit and the order need no content. */
export function learnerView(raw: Catalog | null, log: LearnerLog): Learner {
  const released = raw ? foundationsCatalog(raw) : null;
  const { catalog, archived } = released ? learnerCatalog(released, log) : { catalog: null, archived: [] };
  const keys = new Set(released?.questions.map(qkey));
  const attempts = log.attempts.filter((a) => keys.has(qkey(a)));
  const lessons = new Map(released?.courses.map((c) => [c.slug, c.lessonBodies]));
  const boards = new Map<string, Board>();
  return {
    catalog,
    archived,
    focus: catalog ? currentFocus(log.focuses, catalog) : null,
    board: (only, include = null) => {
      if (!catalog) return null;
      // one board per scope for this log: every screen reading it shares the replays
      const key = `${only ?? ''}|${include ?? ''}`;
      let b = boards.get(key);
      if (!b) boards.set(key, (b = Board.build(catalog, log.attempts, only, include)));
      return b;
    },
    newPerDay: newPerDay(log.settings),
    examSize: setting(log.settings, 'exam_size'),
    limitAt: (now) => todayLimit(log.settings, log.raises, now),
    order: moduleOrder(log.orders),
    certExams: log.certs,
    acted: attempts.length > 0 || log.lessons.some((r) => !!lessons.get(r.course)?.[r.lesson]),
  };
}
