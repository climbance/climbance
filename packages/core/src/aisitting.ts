import type { components } from './api/schema';
import { described, type EngineClient } from './engine';
import type { Outcome } from './sittingrun';

// an AI task's sitting at the desk, what its page says and the requests it
// sends: `api/ai-sitting.md`

export type AIListedTask = components['schemas']['AIListedTask'];
export type AISittingView = components['schemas']['AISittingView'];
export type AIGraded = components['schemas']['AIGraded'];
export type AIAttemptGrading = components['schemas']['AIAttemptGrading'];
export type AISet = components['schemas']['AISet'];
export type AIAblation = components['schemas']['AIAblation'];
export type AIDecisionView = components['schemas']['AIDecisionView'];
export type AIDecisionAnswer = components['schemas']['AIDecisionAnswer'];
export type AIFault = components['schemas']['AIFault'];

export const AI_TASKS_TITLE = 'AI tasks';
export const AI_TASKS_NOTE = 'Write a retriever at the desk, graded on a hidden set of queries.';
export const AI_TASKS_NONE = 'No AI task is landed yet.';
export const AI_RUN_VISIBLE = 'Run the visible set';
export const AI_SUBMIT_HIDDEN = 'Grade on the hidden set';
export const AI_END = 'End the sitting';
export const AI_GRADING = 'Grading. A hidden grading takes a few minutes; this page reads the result when it lands.';
export const AI_ENDED = 'This sitting has ended. Opening the task again starts a new one.';
export const AI_REFERENCE = 'The reference component, on the hidden set';
export const AI_DOCUMENTS = 'The documents';
export const AI_VISIBLE = 'The visible cases';
export const AI_ATTEMPTS = 'Your gradings';
export const AI_INTERFACE = [
  'Define `index(documents, seed)` and `retrieve(query, k)`.',
  '`index` is called once with every document, each a dict with `id` and `text`.',
  '`retrieve` returns up to k document ids, best first.',
  '`import gateway` reaches the models: `gateway.embed(texts)` returns a vector per text, and `gateway.rerank(query, documents)` a score per document.',
  'A stage is a function `retrieve` calls by name: `rewrite(query)` returns a query, and `rerank(query, candidates)` the candidates reordered. A hidden grading removes each stage you define and names any that does not earn its place.',
  'numpy is installed. The run has no network, and the cases reach your component in a fixed order.',
  'Each query counts the tokens its model calls read, by each model\'s own tokenizer, and `index` counts its own. A query over the task\'s token budget scores as a wrong answer, and an index over its budget fails every query.',
];

/** A listed task's title: the setting, or the fix of its planted fault. */
export const aiTaskTitle = (task: AIListedTask) =>
  task.variant_id ? `Fix a planted fault: ${task.setting}` : task.setting;

/** A listed task's page: a fix names its variant. */
export const aiTaskPath = (task: AIListedTask) =>
  task.variant_id ? `/ai-engineering/tasks/${task.id}?fix=${encodeURIComponent(task.variant_id)}` : `/ai-engineering/tasks/${task.id}`;

export const FIX_TITLE = 'Fix the planted fault';
export const FIX_PROMPT =
  'The editor holds a working retriever with one planted fault, which fails the task. Find the fault and fix it. A hidden grading names the slice the fault failed.';

/** What a fix sitting says of its fault once a hidden grading named it, or null before. */
export function faultText(view: AISittingView, grading: AIAttemptGrading | null): string | null {
  const fault = view.fault;
  if (!fault?.slice || fault.slice_score == null) return null;
  const floor = view.task.floors[fault.slice];
  const planted = `The fault failed ${fault.slice}: the planted retriever scored ${scoreText(fault.slice_score)} there, against a floor of ${scoreText(floor ?? 0)}.`;
  const yours = grading?.slice_scores[fault.slice];
  return yours == null ? planted : `${planted} Your fix scored ${scoreText(yours)} on ${fault.slice}.`;
}

const METRICS: Record<string, (params: Record<string, number>) => string> = {
  recall_at_k: (params) => `recall at ${params.k}`,
};

/** The metric as a phrase: "recall at 5". */
export function metricName(metric: string, params: Record<string, number>): string {
  return METRICS[metric]?.(params) ?? metric;
}

/** A score as the page prints it, to two decimals: the bar and the floors are stored that way. */
export const scoreText = (score: number) => score.toFixed(2);

/** The line under the title: the metric, the bar, the sets' sizes. */
export function aiTaskFacts(view: AISittingView): string {
  const task = view.task;
  const hidden = Object.values(task.hidden_counts).reduce((a, b) => a + b, 0);
  return `${metricName(task.metric, task.metric_params)} · bar ${scoreText(task.bar)} · ${task.documents.length} documents · ${task.visible.length} visible cases · ${hidden} hidden`;
}

/** The hidden gradings the sitting has left, as a sentence. */
export function hiddenLeftText(left: number): string {
  if (left === 0) return 'No hidden grading is left in this sitting.';
  return left === 1 ? '1 hidden grading is left in this sitting.' : `${left} hidden gradings are left in this sitting.`;
}

export interface SliceRow {
  slice: string;
  floor: number;
  score: number | null;
  under: boolean;
  hidden: number;
}

/** Each slice with its floor, the grading's score on it, and whether it fell under. */
export function sliceRows(view: AISittingView, grading: AIAttemptGrading | null): SliceRow[] {
  return Object.entries(view.task.floors)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slice, floor]) => ({
      slice,
      floor,
      score: grading?.slice_scores[slice] ?? null,
      under: grading?.under_floor.includes(slice) ?? false,
      hidden: view.task.hidden_counts[slice] ?? 0,
    }));
}

const count = (value: number) => Math.round(value).toLocaleString('en-US');

export type AIServedTask = AISittingView['task'];

/** The task's token budgets, or null where it has none. */
export function budgetText(task: AIServedTask): string | null {
  const parts = [
    task.token_budget != null ? `${count(task.token_budget)} tokens per query` : null,
    task.index_budget != null ? `${count(task.index_budget)} tokens for the index` : null,
  ].filter((one): one is string => one != null);
  return parts.length ? `The token budget: ${parts.join(', and ')}.` : null;
}

/** What a grading's model calls spent, against the task's budgets; null where it counted none. */
export function tokensText(task: AIServedTask, grading: AIAttemptGrading): string | null {
  if (grading.tokens == null || grading.most_tokens == null) return null;
  const query = task.token_budget != null ? `, against a budget of ${count(task.token_budget)}` : '';
  const spent = `Tokens: ${count(grading.tokens)} per query on average, ${count(grading.most_tokens)} at most${query}.`;
  const indexBudget = task.index_budget != null ? `, against a budget of ${count(task.index_budget)}` : '';
  const indexed = grading.index_tokens != null ? ` The index read ${count(grading.index_tokens)}${indexBudget}.` : '';
  const indexOver = task.index_budget != null && (grading.index_tokens ?? 0) > task.index_budget;
  const over = indexOver
    ? ' The index went over its budget, so every query scored as a wrong answer.'
    : grading.over_budget
      ? ` ${grading.over_budget} ${grading.over_budget === 1 ? 'query' : 'queries'} went over the budget, each scored as a wrong answer, and the grading does not pass.`
      : '';
  return spent + indexed + over;
}

/** One grading's verdict, as its first line reads. */
export function gradingVerdict(grading: AIAttemptGrading): string {
  const set = grading.set === 'hidden' ? 'Hidden set' : 'Visible set';
  if (grading.fault) return `${set}: not graded. The engine failed to run it, and it spends nothing.`;
  if (grading.error) return `${set}: ${scoreText(grading.score)}. The component failed.`;
  const under = grading.under_floor.length
    ? ` Under the floor: ${grading.under_floor.join(', ')}.`
    : ' Every slice reached its floor.';
  return `${set}: ${scoreText(grading.score)}, ${grading.passed ? 'passed' : 'not passed'}.${under}`;
}

const signed = (value: number, digits: number) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`;
const interval = (low: number, high: number, digits: number) => `${signed(low, digits)} to ${signed(high, digits)}`;

/** The stages a hidden grading's ablation named, or null where it removed none. */
export function stagesVerdict(grading: AIAttemptGrading): string | null {
  if (grading.ablations.length === 0) return null;
  const unearned = grading.ablations.filter((one) => !one.earned).map((one) => one.stage);
  return unearned.length
    ? `Did not earn its place: ${unearned.join(', ')}.`
    : 'Every declared stage earned its place.';
}

/** One removed stage: the score without it, and the 95% interval on each change. */
export function ablationLine(one: AIAblation): string {
  const verdict = one.earned ? 'earned its place' : 'did not earn its place';
  return `Without ${one.stage}: ${scoreText(one.score)}, score change ${interval(one.score_low, one.score_high, 2)}, model inputs per case ${interval(one.cost_low, one.cost_high, 1)}. It ${verdict}.`;
}

/** The decision's title and its prompt, naming the stage. */
export const decisionTitle = (stage: string) => `Keep ${stage}, or not`;
export const decisionPrompt = (stage: string) =>
  `Before the first hidden grading, decide whether a retriever for this corpus should keep \`${stage}\`. Predict each design's score and its model inputs per query: texts embedded plus documents reranked. Both designs are the reference component, with \`${stage}\` and without it, measured on the hidden set. The measured winner is shown when the sitting ends.`;
export const DECISION_RULE =
  'The stage wins only when removing it drops the hidden score beyond the 95% paired interval. Otherwise the cheaper design wins.';

/** The two designs as the page names them: the stage kept, and none. */
export const designName = (stage: string, keep: boolean) => (keep ? stage : 'none');

export const DECISION_TAKE = 'Take the decision';
export const DECISION_WAITS = 'The measured winner is shown when the sitting ends.';
export const DECISION_HEADERS = ['Design', 'Score', 'Yours', 'Error', 'Inputs per query', 'Yours', 'Ratio'];
export const decisionChoice = (stage: string, keep: boolean) => (keep ? `Keep ${stage}` : `None: remove ${stage}`);
export const decisionChosen = (stage: string, keep: boolean) => `You chose ${designName(stage, keep)}.`;

/** The four predictions the decision asks for, in the order the form lists them. */
export const DECISION_FIELDS = [
  { name: 'kept_score', keep: true, what: 'score' },
  { name: 'kept_cost', keep: true, what: 'model inputs per query' },
  { name: 'removed_score', keep: false, what: 'score' },
  { name: 'removed_cost', keep: false, what: 'model inputs per query' },
] as const;
export const decisionFieldLabel = (stage: string, keep: boolean, what: string) => `${designName(stage, keep)}: ${what}`;

export interface DesignRow {
  design: string;
  measuredScore: number;
  predictedScore: number;
  /** predicted minus measured */
  scoreError: number;
  measuredCost: number;
  predictedCost: number;
  /** predicted over measured */
  costRatio: number;
  won: boolean;
}

/** Each design's measurement beside the learner's prediction, once both exist. */
export function designRows(decision: AIDecisionView): DesignRow[] {
  const { answer, measure } = decision;
  if (!answer || !measure) return [];
  const row = (keep: boolean): DesignRow => {
    const measuredScore = keep ? measure.kept_score : measure.removed_score;
    const predictedScore = keep ? answer.kept_score : answer.removed_score;
    const measuredCost = keep ? measure.kept_cost : measure.removed_cost;
    const predictedCost = keep ? answer.kept_cost : answer.removed_cost;
    return {
      design: designName(decision.stage, keep),
      measuredScore,
      predictedScore,
      scoreError: predictedScore - measuredScore,
      measuredCost,
      predictedCost,
      costRatio: predictedCost / measuredCost,
      won: keep === measure.kept_wins,
    };
  };
  return [row(true), row(false)];
}

/** The measured winner and whether the learner chose it, once the sitting ends. */
export function decisionVerdict(decision: AIDecisionView): string | null {
  const { answer, measure } = decision;
  if (!measure) return null;
  const winner = designName(decision.stage, measure.kept_wins);
  const change = `Removing ${decision.stage} moved the score ${signed(measure.score_low, 3)} to ${signed(measure.score_high, 3)}.`;
  if (!answer) return `The measured winner: ${winner}. ${change} You took no decision.`;
  const chosen = answer.keep === measure.kept_wins ? 'You chose it.' : `You chose ${designName(decision.stage, answer.keep)}.`;
  return `The measured winner: ${winner}. ${change} ${chosen}`;
}

/** A prediction's error as the table prints it. */
export const scoreErrorText = (error: number) => signed(error, 2);
export const costRatioText = (ratio: number) => `${ratio.toFixed(1)}×`;

/** The latest grading on the hidden set, which the slice table reads. */
export function latestHidden(view: AISittingView): AIAttemptGrading | null {
  const found = view.attempts
    .map((one) => one.grading)
    .filter((one): one is AIAttemptGrading => one != null && one.set === 'hidden' && one.fault == null);
  return found.at(-1) ?? null;
}

/** Whether a grading is still running, so the page reads the sitting again. */
export const gradingRunning = (view: AISittingView) => view.attempts.some((one) => one.running);

async function outcome<T>(call: Promise<{ data?: T; error?: unknown }>): Promise<Outcome<T>> {
  try {
    const { data, error } = await call;
    return error === undefined && data !== undefined ? { ok: true, value: data } : { ok: false, refused: described(error) };
  } catch (reason) {
    return { ok: false, refused: described(reason) };
  }
}

export const listAITasks = (client: EngineClient) => outcome(client.GET('/api/ai-tasks'));

/** `variantId` opens the fix of that planted fault; none opens a build. */
export const openAISitting = (client: EngineClient, taskId: string, variantId?: string | null) =>
  outcome(
    client.POST('/api/ai-tasks/{ai_task_id}/sittings', {
      params: { path: { ai_task_id: taskId }, query: variantId ? { variant: variantId } : {} },
    }),
  );

export const readAISitting = (client: EngineClient, sittingId: string) =>
  outcome(client.GET('/api/ai-sittings/{sitting_id}', { params: { path: { sitting_id: sittingId } } }));

export const submitAI = (client: EngineClient, sittingId: string, code: string, set: AISet) =>
  outcome(
    client.POST('/api/ai-sittings/{sitting_id}/attempts', {
      params: { path: { sitting_id: sittingId } },
      body: { code, set },
    }),
  );

export const decideAI = (client: EngineClient, sittingId: string, answer: AIDecisionAnswer) =>
  outcome(
    client.POST('/api/ai-sittings/{sitting_id}/decision', {
      params: { path: { sitting_id: sittingId } },
      body: answer,
    }),
  );

export const endAISitting = (client: EngineClient, sittingId: string) =>
  outcome(client.POST('/api/ai-sittings/{sitting_id}/end', { params: { path: { sitting_id: sittingId } } }));
