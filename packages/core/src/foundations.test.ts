import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  certById, certExam, moduleCertLink, readyCert, foundationsProgress, foundationsTopics, learnerLog, learnerView,
  layoutClusters, levelExam, loadSnapshot, MAP_DIMS, moduleRows, placementPlan, queueStart,
  type Snapshot,
} from './index';

const raw = loadSnapshot(JSON.parse(readFileSync(new URL(
  '../../../tests/fixtures/knowledge/foundations.json',
  import.meta.url,
), 'utf8')) as Snapshot);
const NOW = Date.parse('2026-12-02T12:00:00Z');
const attempt = (id: string, ok: boolean) => ({ kind: 'attempt', line: {
  id, ok, course: 'mixed', t: new Date(NOW - 7_200_000).toISOString(),
} });

describe('the Foundations release', () => {
  it('keeps authoring metadata and releases Foundations topics and lessons with certifications hidden', () => {
    const learner = learnerView(raw, learnerLog([]));
    const c = learner.catalog!.courses[0];
    const board = learner.board(c.slug)!;
    expect(raw.questions.map((q) => q.level)).toEqual([0, 1, 1, 1]);
    expect(raw.courses[0].graph?.lesson('advanced')).toBeDefined();
    expect(learner.catalog!.rules.levels).toEqual({ 0: 'Fundamentals' });
    expect(c.topics.map((t) => [t.slug, t.subs])).toEqual([['core', ['ready']]]);
    expect(foundationsTopics(board, c)[0].rows.map((r) => r.sub)).toEqual(['ready']);
    const map = layoutClusters(c, c.graph!, MAP_DIMS, true);
    expect(map.nodes.map((n) => n.sub).sort()).toEqual(['lesson:intro', 'ready']);
    expect(c.graph?.lesson('intro')?.needs).toEqual([]);
    expect(c.lessonBodies).toEqual({ intro: '# Released lesson' });
    expect(learner.catalog!.questions[0].lesson).toBe('intro#reading');
    expect(certById(learner.catalog, 'mixed-core-associate')).toBeNull();
    expect(certById(raw, 'mixed-core-foundation')).toBeTruthy();
    expect(moduleCertLink(board, c, [])).toBeNull();
    expect(readyCert(board, [])).toBeNull();
  });

  it('scopes Continue, review, drill, placement and assessments at selection', () => {
    const learner = learnerView(raw, learnerLog([attempt('a1', false), attempt('f0', false)]));
    const board = learner.board('mixed')!;
    const c = board.courses[0];
    const start = { ...learner, newLimit: 10 };
    const ids = (qs: { id: string }[]) => qs.map((q) => q.id);
    expect(ids(queueStart('next', null, start)!.queue.scope)).toEqual(['f0']);
    const review = queueStart('review', null, start)!.queue;
    expect(ids(review.reviews(learner.board()!, NOW))).toEqual(['f0']);
    expect(ids(queueStart('drill', { course: 'mixed' }, start)!.queue.scope)).toEqual(['f0']);
    expect(queueStart('drill', { course: 'mixed', level: 1 }, start)!.queue.scope).toEqual([]);
    expect(foundationsTopics(board, c)[0].placeable).toBe(false);
    expect(placementPlan(board, c, 'core')).toBeNull();
    expect(ids(levelExam(board, 0, 10).questions)).toEqual(['f0']);
    expect(certExam(board, c, 'mixed-core-associate')).toBeNull();
    expect(certExam(board, c, 'mixed-core-foundation')).toBeNull();
  });

  it('bases progress, completion and daily limits on released attempts', () => {
    const log = learnerLog([attempt('a1', true), attempt('a2', true)]);
    const learner = learnerView(raw, log);
    const board = learner.board()!;
    const c = board.courses[0];
    expect(learner.acted).toBe(false);
    expect(foundationsProgress(board, c)).toMatchObject({ passed: 0, total: 1, complete: false });
    expect(queueStart('next', null, { ...learner, newLimit: 1 })!.queue.newLeft(board, NOW)).toBe(1);
    const complete = learnerView(raw, learnerLog([attempt('a1', true), attempt('f0', true)])).board()!;
    expect(foundationsProgress(complete, complete.courses[0]).line).toBe('Mixed module fundamentals complete');
    expect(moduleRows(complete, NOW)[0].view.title).toBe('Mixed module fundamentals complete');
    expect(foundationsProgress(complete, c, 'core').line).toBe('Topic complete');
    expect(foundationsProgress(complete, c, 'core', 'ready').line).toBe('Subtopic complete');
    expect(log.attempts).toHaveLength(2);
  });
});
