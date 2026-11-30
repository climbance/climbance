import { describe, expect, it } from 'vitest';

import { ablationLine, gradingVerdict, stagesVerdict, hiddenLeftText, latestHidden, sliceRows, type AIAttemptGrading, type AISittingView } from './index';

const grading = (over: Partial<AIAttemptGrading>): AIAttemptGrading => ({
  id: 'g1',
  ai_attempt_id: 'a1',
  created_at: '2026-11-29T00:00:00Z',
  set: 'hidden',
  score: 0.84,
  slice_scores: { split: 0.61, typical: 0.95 },
  under_floor: ['split'],
  passed: false,
  ablations: [],
  ...over,
});

const view = (gradings: AIAttemptGrading[]): AISittingView =>
  ({
    sitting: { id: 's1', user_id: 'u-4f9c2a', ai_task_id: 't1', started_at: '2026-11-29T00:00:00Z', hidden_gradings: 3 },
    task: { floors: { typical: 0.87, split: 0.82 }, hidden_counts: { split: 54, typical: 63 } },
    attempts: gradings.map((g) => ({ attempt: { id: g.ai_attempt_id }, grading: g, running: false })),
    hidden_left: 2,
    reference: null,
  }) as unknown as AISittingView;

describe('an AI sitting', () => {
  it('names the slice under its floor', () => {
    expect(gradingVerdict(grading({}))).toBe('Hidden set: 0.84, not passed. Under the floor: split.');
  });

  it('reads a fault as spending nothing', () => {
    expect(gradingVerdict(grading({ fault: 'down', under_floor: [] }))).toMatch(/spends nothing/);
  });

  it('marks each slice by the latest hidden grading, a fault skipped', () => {
    const shown = view([grading({}), grading({ id: 'g2', ai_attempt_id: 'a2', fault: 'down' })]);
    const rows = sliceRows(shown, latestHidden(shown));
    expect(rows.map((r) => [r.slice, r.score, r.under, r.hidden])).toEqual([
      ['split', 0.61, true, 54],
      ['typical', 0.95, false, 63],
    ]);
  });

  it('counts the hidden gradings left', () => {
    expect(hiddenLeftText(1)).toBe('1 hidden grading is left in this sitting.');
    expect(hiddenLeftText(0)).toBe('No hidden grading is left in this sitting.');
  });

  it('names each stage that did not earn its place', () => {
    const ablated = grading({
      ablations: [
        { stage: 'rewrite', score: 0.84, score_low: 0, score_high: 0, cost_low: 0, cost_high: 0, earned: false },
        { stage: 'rerank', score: 0.7, score_low: -0.2, score_high: -0.08, cost_low: -20, cost_high: -20, earned: true },
      ],
    });
    expect(stagesVerdict(ablated)).toBe('Did not earn its place: rewrite.');
    expect(ablationLine(ablated.ablations[1])).toBe(
      'Without rerank: 0.70, score change −0.20 to −0.08, model inputs per case −20.0 to −20.0. It earned its place.',
    );
  });

  it('says nothing of stages where none was removed', () => {
    expect(stagesVerdict(grading({}))).toBeNull();
  });
});
