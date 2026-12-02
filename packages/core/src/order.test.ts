import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import { examModule, knowledgeHome, learnerLog, learnerView, loadSnapshot, moduleRows, modulesInOrder } from './index';
import { byKnowledgeOrder } from './order';

const snapshot = loadSnapshot(JSON.parse(readFileSync(
  new URL('../../../tests/fixtures/knowledge/module-order.json', import.meta.url), 'utf8',
)));
const DEFAULT = ['ai-eng', 'sys-design', 'algo', 'py'];
const T = '2026-11-10T10:00:00Z';
const NOW = Date.parse(T);

it.each([
  { account: 'new', records: [] },
  { account: 'returning', records: [{ kind: 'order', line: { t: T, courses: ['py', 'algo', 'sys-design', 'ai-eng'] } }] },
])(
  'uses the Knowledge default for released modules on a $account account',
  ({ records }) => {
    const learner = learnerView(snapshot, learnerLog(records));
    const { catalog, board } = learner;
    const all = board()!;
    expect(knowledgeHome(all, [], NOW).rows.map((r) => r.c.slug)).toEqual(DEFAULT);
    expect(modulesInOrder(catalog!.courses, board, () => true).map(({ c }) => c.slug)).toEqual(DEFAULT);
    expect(examModule(catalog!, null)).toBe('ai-eng');
    expect(examModule(catalog!, 'py')).toBe('py');
    expect(moduleRows(all, NOW).map((r) => r.c.slug)).toEqual(['ai-eng', 'algo', 'py', 'sys-design']);
  },
);

it('uses Knowledge order to break ties between eligible lessons and certification exams', () => {
  const attempts = DEFAULT.map((course) => ({ kind: 'attempt', line: { t: T, course, id: 'first', ok: true } }));
  const home = (records: Parameters<typeof learnerLog>[0]) =>
    knowledgeHome(learnerView(snapshot, learnerLog(records)).board()!, [], NOW);
  const archived = { kind: 'status', line: { t: T, course: 'ai-eng', status: 'archived' } };
  expect(home([]).toRead?.c.slug).toBe('ai-eng');
  expect(home(attempts).toTake?.c.slug).toBe('ai-eng');
  expect(home([archived]).toRead?.c.slug).toBe('sys-design');
  expect(home([...attempts, archived]).toTake?.c.slug).toBe('sys-design');
});

it('keeps other released modules after the default in their published order', () => {
  expect(byKnowledgeOrder(['other-z', 'py', 'other-a', 'algo'], (s) => s)).toEqual([
    'algo', 'py', 'other-z', 'other-a',
  ]);
});
