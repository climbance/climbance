import { describe, expect, it } from 'vitest';

import type { components } from './api/schema';
import { cardKnowledge, cardPanel, formCards } from './cardpage';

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
  problem: { id, slug: `slug-${id}`, title: id, difficulty: 'easy' },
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

  it("reads a form's recall in short, as its strip already names the form", () => {
    const recalled = {
      ...studied(true),
      recall: [{ template_id: 't1', last_at: '2026-11-22T08:00:00Z', hints: ['notes'], verified: true }],
    } as unknown as components['schemas']['Studied'];
    expect(formCards(recalled, NOW).map((one) => one.status)).toEqual([
      '2 days ago · passed · 1 hint',
      'Never recalled',
      'No case checks it',
    ]);
  });

  it('lists a rung under every form it practises', () => {
    const [first, , third] = formCards(studied(true), NOW);
    expect(first.rungs.map((one) => one.problemSlug)).toEqual(['slug-p1', 'slug-p2']);
    expect(third.rungs.map((one) => one.problemSlug)).toEqual(['slug-p2', 'slug-p3']);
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
    expect(found?.label).toBe('Complexity and more: Sliding windows in Fundamentals →');
  });

  it('offers no link when no subtopic names the technique', () => {
    expect(cardKnowledge([course('py', 'hashing')], { technique: 'sliding-window', module: 'py' })).toBeNull();
  });
});

describe('cardPanel', () => {
  const next = (template: string, opens: string) => ({ kind: 'check', template_id: template, opens, owed: null });
  const at = (state: string, extra: Record<string, unknown> = {}, recalled: string[] = ['t1']) => {
    const base = studied(true) as unknown as Record<string, unknown>;
    return {
      ...base,
      recall: recalled.map((id) => ({ template_id: id, last_at: '2026-11-20T00:00:00Z', hints: [], verified: true })),
      probes: [{ problem: { id: 'q1', slug: 'probe-one', title: 'Probe one' }, attempted: false }],
      status: {
        state,
        started_at: '2026-11-01T00:00:00Z',
        next: null,
        ladder: { rungs: 3, solved: 1, required: 2, required_solved: 1, gaps: 1 },
        recall: [],
        last_at: null,
        checks: [],
        probe_left: true,
        lapses: [],
        ...extra,
      },
    } as unknown as components['schemas']['Studied'];
  };

  it('offers nothing before a run', () => {
    expect(cardPanel(studied(false), NOW)).toBeNull();
  });

  it('counts the required rungs on Learn, and names the next rung', () => {
    const panel = cardPanel(at('acquiring'), NOW)!;
    expect(panel.bar).toMatchObject({ value: 1, total: 2, text: '1 of 2 required rungs solved' });
    expect(panel.next).toMatchObject({ title: 'p2', label: 'Solve the problem', act: { kind: 'problem', problemSlug: 'slug-p2' } });
    expect(panel.secondary?.label).toBe('Recall a form');
    expect(panel.counts).toBe('1 of 3 rungs solved · 1 of 3 forms recalled · 1 probe drawn');
  });

  it('gives Wait no bar and no press of its own, only the day the check opens', () => {
    const panel = cardPanel(at('consolidating', { checks: [next('t1', '2026-11-27T12:00:00Z')] }), NOW)!;
    expect(panel.bar).toBeNull();
    expect(panel.next).toBeNull();
    expect(panel.line).toMatch(/^Your first check opens on .+, in 3 days\. A recall before then moves it later\.$/);
    expect(panel.secondary?.label).toBe('Recall a form anyway');
  });

  it('counts a form passed once recalled with no check waited for, and names the open check', () => {
    const checks = [next('t2', '2026-11-20T00:00:00Z')];
    const panel = cardPanel(at('consolidating', { checks }, ['t1', 't2']), NOW)!;
    expect(panel.bar).toMatchObject({ value: 1, total: 2, text: '1 of 2 spaced checks passed' });
    expect(panel.next).toMatchObject({ title: 't2', label: 'Recall this form', act: { kind: 'recall', template: 't2' } });
    expect(panel.secondary).toEqual({ label: 'Solve a probe', act: { kind: 'problem', problemSlug: 'probe-one' } });
  });

  it('asks for a form never recalled, which has no check yet, and then the probe alone', () => {
    expect(cardPanel(at('consolidating'), NOW)!.next?.title).toBe('t2');
    const panel = cardPanel(at('consolidating', {}, ['t1', 't2']), NOW)!;
    expect(panel.next).toMatchObject({ title: 'Probe one', label: 'Solve a probe' });
    expect(panel.secondary).toBeNull();
  });

  it('reads a lapsed card as checked again, with the missed form named', () => {
    const lapses = [{ title: 't1', at: '2026-11-22T00:00:00Z' }];
    const panel = cardPanel(at('lapsed', { lapses, checks: [next('t1', '2026-11-23T00:00:00Z')], probe_left: false }, ['t1', 't2']), NOW)!;
    expect(panel.goal).toBe('Recall the missed forms again');
    expect(panel.line).toMatch(/^Missed t1 on /);
    expect(panel.counts).toMatch(/· 1 lapse$/);
  });
});
