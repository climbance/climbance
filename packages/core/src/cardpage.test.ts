import { describe, expect, it } from 'vitest';

import type { components } from './api/schema';
import { cardKnowledge, formCards } from './cardpage';

const NOW = Date.parse('2026-11-24T12:00:00Z');

const template = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  slug: id,
  title: id,
  trigger: `when ${id}`,
  code: 'pass\n',
  optional: false,
  kind: 'code',
  cases: [{ expected: 1 }],
  ...extra,
});

const rung = (id: string, templates: string[], required: boolean, solved: boolean) => ({
  problem: { id, title: id, difficulty: 'easy' },
  templates,
  required,
  solved,
  skipped: false,
});

const studied = (run: boolean) =>
  ({
    card: {
      brief: '## Core idea\n\nIdea.\n\n## Open\n\nExactly k.',
      templates: [template('t1'), template('t2'), template('t3', { optional: true, kind: 'procedure', cases: [] })],
    },
    run: run ? { started_at: '2026-11-01T00:00:00Z' } : null,
    rungs: [rung('p1', ['t1'], true, true), rung('p2', ['t1', 't3'], true, false), rung('p3', ['t3'], false, false)],
    gaps: [{ template_id: 't2', slug: 't2', title: 't2' }],
    recall: [],
    probes: [],
    waiting: [],
  }) as unknown as components['schemas']['Studied'];

describe('formCards', () => {
  it('numbers the forms in their authored order', () => {
    expect(formCards(studied(true), NOW).map((one) => one.label)).toEqual(['Form 1', 'Form 2', 'Form 3']);
  });

  it('lists a rung under every form it practises', () => {
    const [first, , third] = formCards(studied(true), NOW);
    expect(first.rungs.map((one) => one.problemId)).toEqual(['p1', 'p2']);
    expect(third.rungs.map((one) => one.problemId)).toEqual(['p2', 'p3']);
  });

  it('marks the solved rungs and the next one once a run is open, and none before', () => {
    const [first] = formCards(studied(true), NOW);
    expect(first.rungs.map((one) => one.status?.mark)).toEqual(['solved', 'next']);
    expect(formCards(studied(false), NOW)[0].rungs.map((one) => one.status)).toEqual([null, null]);
  });

  it('flags a gap, and gives the hard form to the optional form alone', () => {
    const [first, second, third] = formCards(studied(true), NOW);
    expect([first.gap, second.gap, third.gap]).toEqual([false, true, false]);
    expect(first.hard).toBeNull();
    expect(third.hard).toEqual({ label: 'The hard form', text: 'Exactly k.' });
    expect(third.badges).toEqual(['optional', 'procedure']);
  });
});

describe('cardKnowledge', () => {
  const course = (slug: string, technique: string) =>
    ({
      slug,
      title: slug.toUpperCase(),
      topics: [{ slug: 'core', subs: ['windows'], subTitles: { windows: 'Sliding windows' }, subTechniques: { windows: [technique] } }],
    }) as unknown as Parameters<typeof cardKnowledge>[0][number];

  it("links the primary module's subtopic naming the technique", () => {
    const found = cardKnowledge([course('other', 'sliding-window'), course('py', 'sliding-window')], {
      technique: 'sliding-window',
      module: 'py',
    });
    expect(found?.subtopic.module).toBe('py');
    expect(found?.label).toBe('Complexity and more: Sliding windows in Knowledge →');
  });

  it('offers no link when no subtopic names the technique', () => {
    expect(cardKnowledge([course('py', 'hashing')], { technique: 'sliding-window', module: 'py' })).toBeNull();
  });
});
