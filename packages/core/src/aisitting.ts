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
  'numpy is installed. The run has no network, and the cases reach your component in a fixed order.',
];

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

export const openAISitting = (client: EngineClient, taskId: string) =>
  outcome(client.POST('/api/ai-tasks/{ai_task_id}/sittings', { params: { path: { ai_task_id: taskId } } }));

export const readAISitting = (client: EngineClient, sittingId: string) =>
  outcome(client.GET('/api/ai-sittings/{sitting_id}', { params: { path: { sitting_id: sittingId } } }));

export const submitAI = (client: EngineClient, sittingId: string, code: string, set: AISet) =>
  outcome(
    client.POST('/api/ai-sittings/{sitting_id}/attempts', {
      params: { path: { sitting_id: sittingId } },
      body: { code, set },
    }),
  );

export const endAISitting = (client: EngineClient, sittingId: string) =>
  outcome(client.POST('/api/ai-sittings/{sitting_id}/end', { params: { path: { sitting_id: sittingId } } }));
