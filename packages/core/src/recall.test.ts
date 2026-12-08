import { describe, expect, it } from 'vitest';

import {
  failures,
  nextHint,
  recallBlank,
  recallMenu,
  runRecall,
  type components,
  type EngineClient,
} from './index';

type RecallAttempt = components['schemas']['RecallAttempt'];
type Outcome = components['schemas']['CaseOutcome'];

const ran = (outcomes: Outcome[], hints: RecallAttempt['hints'] = []): RecallAttempt =>
  ({ results: outcomes.map((outcome, i) => ({ case_id: `c${i}`, outcome })), hints }) as RecallAttempt;

describe('the recall trainer', () => {
  it('offers the notes, then the form, then nothing', () => {
    expect([nextHint([]), nextHint(['notes'])]).toEqual(['notes', null]);
  });

  it('opens on the signature and an indented blank line', () => {
    expect(recallBlank('def solve(a, x):')).toBe('def solve(a, x):\n    ');
  });

  it('names the failures by severity', () => {
    expect(failures(ran(['wrong', 'crashed', 'passed', 'wrong']).results!)).toEqual(['1 crashed', '2 wrong answer']);
    expect(failures(ran(['passed', 'passed']).results!)).toEqual([]);
    expect(failures([])).toEqual([]);
  });
});

describe("the trainer's menu and requests", () => {
  const templates = [
    { slug: 'a', title: 'Lower bound', optional: false, recallable: true },
    { slug: 'b', title: 'Upper bound', optional: true, recallable: true },
    { slug: 'c', title: 'Procedure', optional: false, recallable: false },
  ] as components['schemas']['Prompted']['templates'];

  it('names each form, offers none no case checks, and names the one recalled', () => {
    const menu = recallMenu({ templates, template_slug: 'b' });
    expect(menu.here).toBe('Upper bound');
    expect(menu.items.map((one) => [one.note, one.enabled, one.current])).toEqual([
      [null, true, false],
      ['optional', true, true],
      ['no cases', false, false],
    ]);
    expect(recallMenu({ templates, template_slug: 'zz' }).here).toBe('a form');
  });

  it('reports a refused run in words rather than throwing', async () => {
    const client = { POST: () => Promise.resolve({ error: { detail: 'too many' } }) } as unknown as EngineClient;
    const ran = await runRecall(client, 'card', 'a', 'code', []);
    expect(ran.ok).toBe(false);
  });
});
