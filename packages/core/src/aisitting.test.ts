import { describe, expect, it } from 'vitest';

import { ablationLine, aiTaskPath, aiTaskTitle, budgetText, tokensText, decisionVerdict, faultText, type AIListedTask, designRows, gradingVerdict, stagesVerdict, type AIDecisionView, hiddenLeftText, latestHidden, sliceRows, type AIAttemptGrading, type AISittingView } from './index';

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
  const budgeted = { token_budget: 400, index_budget: 60000 } as AISittingView['task'];
  const spent = { tokens: 312.4, most_tokens: 410, index_tokens: 52000 };

  it('states the task\'s budgets, and none where it has none', () => {
    expect(budgetText(budgeted)).toBe('The token budget: 400 tokens per query, and 60,000 tokens for the index.');
    expect(budgetText({} as AISittingView['task'])).toBeNull();
  });

  it('reads the queries over the budget as failing the grading', () => {
    expect(tokensText(budgeted, grading({ ...spent, over_budget: 3 }))).toBe(
      'Tokens: 312 per query on average, 410 at most, against a budget of 400. The index read 52,000, against a budget of 60,000. 3 queries went over the budget, each scored as a wrong answer, and the grading does not pass.',
    );
  });

  it('reads an index over its budget as failing every query', () => {
    expect(tokensText(budgeted, grading({ ...spent, index_tokens: 61000, over_budget: 0 }))).toMatch(
      /index went over its budget, so every query scored as a wrong answer\.$/,
    );
  });

  it('counts the tokens of a task without a budget, and nothing of a grading from before', () => {
    expect(tokensText({} as AISittingView['task'], grading({ ...spent, over_budget: 0 }))).toBe(
      'Tokens: 312 per query on average, 410 at most. The index read 52,000.',
    );
    expect(tokensText(budgeted, grading({}))).toBeNull();
  });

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

  const decision = (over: Partial<AIDecisionView>): AIDecisionView => ({
    stage: 'rerank',
    answer: {
      id: 'd1',
      user_id: 'u-4f9c2a',
      ai_task_id: 't1',
      ai_sitting_id: 's1',
      created_at: '2026-11-29T00:00:00Z',
      stage: 'rerank',
      keep: true,
      kept_score: 0.9,
      removed_score: 0.8,
      kept_cost: 42,
      removed_cost: 1,
    },
    measure: {
      id: 'm1',
      created_at: '2026-11-29T00:00:00Z',
      ai_task_id: 't1',
      stage: 'rerank',
      kept_score: 0.94,
      removed_score: 0.976,
      kept_cost: 21,
      removed_cost: 1,
      score_low: -0.004,
      score_high: 0.076,
      kept_wins: false,
    },
    ...over,
  });

  it('names the measured winner and the design the learner chose', () => {
    expect(decisionVerdict(decision({}))).toBe(
      'The measured winner: none. Removing rerank moved the score −0.004 to +0.076. You chose rerank.',
    );
  });

  it('withholds the winner while the sitting runs', () => {
    expect(decisionVerdict(decision({ measure: null }))).toBeNull();
    expect(designRows(decision({ measure: null }))).toEqual([]);
  });

  it('scores each prediction against the measurement', () => {
    const [kept, none] = designRows(decision({}));
    expect([kept.design, kept.scoreError.toFixed(2), kept.costRatio, kept.won]).toEqual(['rerank', '-0.04', 2, false]);
    expect([none.design, none.won]).toEqual(['none', true]);
  });
});

describe('a fix sitting', () => {
  const fixing = (fault: AISittingView['fault']) => ({ ...view([]), fault }) as AISittingView;

  it('withholds the fault until a hidden grading names it', () => {
    expect(faultText(fixing({ slice: null, score: null, slice_score: null }), null)).toBeNull();
  });

  it('names the slice the fault failed, beside the fix\'s score on it', () => {
    const named = fixing({ slice: 'split', score: 0.82, slice_score: 0.5 });
    expect(faultText(named, grading({ slice_scores: { split: 0.95 } }))).toBe(
      'The fault failed split: the planted retriever scored 0.50 there, against a floor of 0.82. Your fix scored 0.95 on split.',
    );
  });

  it('lists a fix apart from the build of the same task', () => {
    const listed = { id: 't1', variant_id: 'v 1', setting: 'Varrow Bay' } as AIListedTask;
    expect([aiTaskTitle(listed), aiTaskPath(listed)]).toEqual(['Fix a planted fault: Varrow Bay', '/ai-engineering/tasks/t1?fix=v%201']);
    expect(aiTaskPath({ ...listed, variant_id: null })).toBe('/ai-engineering/tasks/t1');
  });
});
