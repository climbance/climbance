import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import { learnerLog, learnerView, loadSnapshot, moduleRows } from './index';
import { byKnowledgeOrder, knowledgeModuleSegment, knowledgeModuleSlug } from './order';

it.each([
  ['py', 'python'], ['python', '~python'], ['queue', '~queue'],
  ['networks', 'networks'], ['~python', '~~python'],
])('opens the published module %s at its own path', (slug, segment) => {
  expect(knowledgeModuleSegment(slug)).toBe(segment);
  expect(knowledgeModuleSlug(segment)).toBe(slug);
});

it('opens old module links against the published catalog', () => {
  const literal = { slug: 'python' };
  expect(knowledgeModuleSlug('python', [literal])).toBe('python');
  expect(knowledgeModuleSlug('python', [literal, { slug: 'py' }])).toBe('py');
});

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
    expect(byKnowledgeOrder(moduleRows(all, NOW), (r) => r.c.slug).map((r) => r.c.slug)).toEqual(DEFAULT);
    expect(byKnowledgeOrder(catalog!.courses, (c) => c.slug).map((c) => c.slug)).toEqual(DEFAULT);
    expect(moduleRows(all, NOW).map((r) => r.c.slug)).toEqual(['ai-eng', 'algo', 'py', 'sys-design']);
  },
);

it('keeps other released modules after the default in their published order', () => {
  expect(byKnowledgeOrder(['other-z', 'py', 'other-a', 'algo'], (s) => s)).toEqual([
    'algo', 'py', 'other-z', 'other-a',
  ]);
});
