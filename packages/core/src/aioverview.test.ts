import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AI_TASKS_NOTE,
  AI_TASKS_WAIT_MS,
  aiBrowse,
  aiChooseNow,
  aiListNow,
  aiKnowledge,
  aiOverview,
  continueCounts,
  continueLine,
  continuePlan,
  learnerLog,
  learnerView,
  loadSnapshot,
  type AIKnowledge,
  type Snapshot,
} from './index';
import type { components } from './api/schema';

type Task = components['schemas']['AIListedTask'];

const task = (setting: string, extra: Partial<Task> = {}): Task => ({
  id: `t-${setting}`,
  variant_id: null,
  kind: 'retrieval',
  setting,
  documents: 40,
  visible: 10,
  hidden: 30,
  open_sitting_id: null,
  best_hidden: null,
  passed: false,
  open_attempts: 0,
  bar: 0.7,
  ...extra,
});

const OPENED = { open_sitting_id: 's-1' };
const STARTED = { open_sitting_id: 's-1', open_attempts: 2 };

const knowing = (extra: Partial<AIKnowledge> = {}): AIKnowledge => ({
  reviews: 0,
  newLeft: 4,
  blocked: false,
  newLimit: 10,
  next: { lesson: null, title: 'Chunking documents', topic: 'Retrieval', passed: 2, total: 6 },
  ...extra,
});

describe('aiOverview', () => {
  it('opens on the reviews due, counted with their learning steps, before any task', () => {
    const { hero, then } = aiOverview(knowing({ reviews: 3 }), [task('Harbour', STARTED)]);
    expect(hero).toMatchObject({
      eyebrow: 'Practise next',
      title: '3 reviews due',
      label: 'Review now',
      act: { kind: 'review' },
    });
    expect(hero.note).toBe('4 new questions left today');
    expect(then.map((one) => one.title)).toEqual(['Harbour', 'Chunking documents']);
  });

  it('counts one review and one new question in the singular, and drops an empty note', () => {
    expect(aiOverview(knowing({ reviews: 1, newLeft: 1 }), []).hero).toMatchObject({
      title: '1 review due',
      note: '1 new question left today',
    });
    expect(aiOverview(knowing({ reviews: 2, newLeft: 0 }), []).hero.note).toBeNull();
  });

  it('never calls a task unfinished on a page view alone', () => {
    const { hero, then } = aiOverview(knowing(), [task('Harbour', OPENED)]);
    expect(hero).toMatchObject({ title: 'Chunking documents', label: 'Start the questions' });
    expect(then).toEqual([
      {
        title: 'Harbour',
        note: AI_TASKS_NOTE,
        act: { kind: 'task', task: task('Harbour', OPENED) },
        label: 'Continue the task',
      },
    ]);
  });

  it('continues an unfinished task before new questions, naming its best score against its bar', () => {
    const graded = task('Harbour', { best_hidden: 0.62 });
    const { hero, then } = aiOverview(knowing(), [graded]);
    expect(hero).toMatchObject({ title: 'Harbour', note: 'Best 0.62, needs 0.70', label: 'Continue the task' });
    expect(then.map((one) => one.title)).toEqual(['Chunking documents']);
    expect(aiOverview(knowing(), [task('Harbour', STARTED)]).hero.note).toBe('Started, not graded yet');
  });

  it('offers a passed task nowhere', () => {
    const { hero, then } = aiOverview(knowing(), [task('Harbour', { ...STARTED, passed: true, best_hidden: 0.9 })]);
    expect(hero.title).toBe('Chunking documents');
    expect(then).toEqual([]);
  });

  it('takes the first of several unfinished tasks, and lists the next under it', () => {
    const { hero, then } = aiOverview(knowing(), [
      task('Quay', OPENED),
      task('Harbour', STARTED),
      task('Ferry', { best_hidden: 0.4 }),
    ]);
    expect(hero.title).toBe('Harbour');
    expect(then.map((one) => one.title)).toEqual(['Ferry', 'Chunking documents']);
  });

  it('chooses from the knowledge alone where the tasks failed to load', () => {
    const { hero, then } = aiOverview(knowing(), null);
    expect(hero.title).toBe('Chunking documents');
    expect(then).toEqual([]);
    expect(aiOverview(knowing({ newLeft: 0, next: null }), null).hero).toMatchObject({
      label: 'Browse the tasks',
      act: { kind: 'tasks' },
    });
  });

  it('names a lesson by its title, opens it, and says read next in the Then list', () => {
    const lesson = knowing({
      next: { lesson: 'why-retrieve', title: 'What retrieval is for', topic: 'Retrieval', passed: 0, total: 6 },
    });
    expect(aiOverview(lesson, []).hero).toMatchObject({
      title: 'What retrieval is for',
      note: 'Retrieval · 0/6 passed',
      label: 'Read the lesson',
      act: { kind: 'lesson', lesson: 'why-retrieve' },
    });
    expect(aiOverview({ ...lesson, reviews: 2 }, []).then[0].note).toBe('Read next · Retrieval · 0/6 passed');
  });

  it('keeps an unfinished task first when the day’s limit is reached', () => {
    const { hero, then } = aiOverview(knowing({ newLeft: 0, blocked: true }), [task('Harbour', STARTED)]);
    expect(hero.title).toBe('Harbour');
    expect(then).toEqual([]);
  });

  it('says the day is done where the limit alone stopped the questions, in the outlined press', () => {
    expect(aiOverview(knowing({ newLeft: 0, blocked: true }), [task('Harbour')]).hero).toEqual({
      eyebrow: 'Today',
      title: 'Done for today',
      note: "Today's 10 new questions are done.",
      act: { kind: 'raise' },
      label: 'Add 5 new questions',
      outlined: true,
    });
  });

  it('says nothing is due, and offers a task not yet passed, else the tasks', () => {
    const empty = knowing({ newLeft: 0, next: null });
    expect(aiOverview(empty, [task('Harbour')])).toEqual({
      hero: {
        eyebrow: 'Today',
        title: 'Nothing due today',
        note: 'No new questions are ready.',
        act: { kind: 'task', task: task('Harbour') },
        label: 'Open a task',
        outlined: false,
      },
      then: [],
    });
    expect(aiOverview(empty, [task('Harbour', { passed: true })]).hero.label).toBe('Browse the tasks');
  });

  it('names a fix by its planted fault', () => {
    expect(aiOverview(knowing(), [task('Harbour', { ...STARTED, variant_id: 'v1' })]).hero.title).toBe(
      'Fix a planted fault: Harbour',
    );
  });
});

describe('aiChooseNow', () => {
  it('waits for the knowledge, then for the tasks, at most the wait', () => {
    expect(aiChooseNow({ knowledge: null, tasks: 'settled', waitedMs: 5000 })).toBe(false);
    expect(aiChooseNow({ knowledge: knowing(), tasks: 'loading', waitedMs: 100 })).toBe(false);
    expect(aiChooseNow({ knowledge: knowing(), tasks: 'settled', waitedMs: 100 })).toBe(true);
    expect(aiChooseNow({ knowledge: knowing(), tasks: 'loading', waitedMs: AI_TASKS_WAIT_MS })).toBe(true);
  });

  it('chooses at once where reviews are due, since no task outranks them', () => {
    expect(aiChooseNow({ knowledge: knowing({ reviews: 1 }), tasks: 'loading', waitedMs: 0 })).toBe(true);
  });

  it('holds Then and Browse for the tasks even where reviews are due', () => {
    expect(aiListNow({ knowledge: knowing({ reviews: 1 }), tasks: 'loading', waitedMs: 0 })).toBe(false);
    expect(aiListNow({ knowledge: knowing({ reviews: 1 }), tasks: 'loading', waitedMs: AI_TASKS_WAIT_MS })).toBe(true);
  });
});

describe('aiBrowse', () => {
  it('counts the tasks, in the singular for one', () => {
    expect(aiBrowse([task('Harbour', { passed: true })])).toEqual({
      tasks: [
        { value: 1, label: 'task' },
        { value: 1, label: 'passed' },
      ],
    });
    expect(aiBrowse(null)).toEqual({ tasks: null });
  });
});

describe('aiKnowledge', () => {
  const raw = loadSnapshot(
    JSON.parse(
      readFileSync(new URL('../../../tests/fixtures/knowledge/foundations.json', import.meta.url), 'utf8'),
    ) as Snapshot,
  );
  const NOW = Date.parse('2026-12-02T12:00:00Z');

  it('reads the next group of a module nobody has answered, and no review', () => {
    const learner = learnerView(raw, learnerLog([]));
    const k = aiKnowledge(learner.board, 10, NOW, [], 'mixed')!;
    expect(k.reviews).toBe(0);
    expect(k.next).not.toBeNull();
  });

  it('offers no more new questions than the module has unseen, here and in Continue', () => {
    const learner = learnerView(raw, learnerLog([]));
    expect(learner.board('mixed')!.questions()).toHaveLength(1);
    expect(aiKnowledge(learner.board, 10, NOW, [], 'mixed')!.newLeft).toBe(1);
    const counts = continueCounts(continuePlan(learner.board, 'mixed', 10)!, NOW);
    expect(continueLine(counts)).toContain('1 new left today');
  });

  it('counts a failed answer as a review', () => {
    const failed = {
      kind: 'attempt',
      line: { id: 'f0', ok: false, course: 'mixed', t: new Date(NOW - 7_200_000).toISOString() },
    };
    const learner = learnerView(raw, learnerLog([failed]));
    expect(aiKnowledge(learner.board, 10, NOW, [], 'mixed')!.reviews).toBe(1);
  });
});
