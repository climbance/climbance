import { describe, expect, it } from 'vitest';

import type { components } from './api/schema';
import { cardSteps } from './cardsteps';

type CardStatus = components['schemas']['CardStatus'];

const NOW = Date.parse('2026-11-10T09:00:00Z');
const day = (iso: string) => new Date(iso).toLocaleDateString();
const BEFORE = '2026-11-08T09:00:00Z';
const AFTER = '2026-11-12T09:00:00Z';
const LATER = '2026-11-14T09:00:00Z';

const status = (extra: Partial<CardStatus>): CardStatus => ({
  started_at: '2026-11-01T00:00:00Z',
  state: 'acquiring',
  next: null,
  ladder: { rungs: 4, solved: 2, required: 3, required_solved: 1, gaps: 0 },
  recall: [],
  last_at: null,
  checks: [],
  probe_left: false,
  lapses: [],
  ...extra,
});

const check = (opens: string, owed: string) => ({ kind: 'check' as const, template_id: 't1', opens, owed });
const marks = (found: CardStatus) => cardSteps(found, NOW)?.steps.map((one) => one.mark);

describe("a card's steps", () => {
  it('shows no strip on a card not started', () => {
    expect(cardSteps(status({ state: 'not_started', started_at: null, ladder: null }), NOW)).toBeNull();
  });

  it('reads an acquiring card as Learn, counting its required rungs', () => {
    const view = cardSteps(status({}), NOW);
    expect(view?.current).toBe('Learn');
    expect(marks(status({}))).toEqual(['current', 'ahead', 'ahead', 'ahead']);
    expect(view?.line).toBe('Solve the required rungs: 1 of 3 solved');
    expect(view?.spoken).toBe('Step 1 of 4: Learn');
  });

  it('reads a consolidating card whose check has not opened as Wait', () => {
    const waiting = status({ state: 'consolidating', checks: [check(AFTER, LATER)], probe_left: true });
    const view = cardSteps(waiting, NOW);
    expect(view?.current).toBe('Wait');
    expect(marks(waiting)).toEqual(['done', 'current', 'ahead', 'ahead']);
    expect(view?.line).toBe(`Spaced check opens ${day(AFTER)} · solve a probe`);
  });

  it('reads an open check as Check, counting the forms to recall', () => {
    const open = status({ state: 'consolidating', checks: [check(BEFORE, AFTER), check(AFTER, LATER)] });
    const view = cardSteps(open, NOW);
    expect(view?.current).toBe('Check');
    expect(view?.line).toBe(`Recall 1 form from memory by ${day(AFTER)}`);
  });

  it('says since when an owed check is owed', () => {
    const owed = status({ state: 'consolidating', checks: [check(BEFORE, BEFORE)] });
    expect(cardSteps(owed, NOW)?.line).toBe(`Recall 1 form from memory, owed since ${day(BEFORE)}`);
  });

  it('reads a card waiting on a probe alone as Check', () => {
    const probe = status({ state: 'consolidating', probe_left: true });
    expect(cardSteps(probe, NOW)).toMatchObject({ current: 'Check', line: 'Solve a probe' });
  });

  it('reads a graduated card as Kept, with its next recall', () => {
    const kept = status({ state: 'graduated', next: { kind: 'recall', template_id: 't1', opens: AFTER } });
    expect(marks(kept)).toEqual(['done', 'done', 'done', 'current']);
    expect(cardSteps(kept, NOW)).toMatchObject({ current: 'Kept', line: `Next recall due ${day(AFTER)}` });
    expect(cardSteps(status({ state: 'graduated' }), NOW)?.line).toBe('Every form is kept');
  });

  it('reads a lapsed card as Check again, naming the form the review missed', () => {
    const lapsed = status({
      state: 'lapsed',
      checks: [check(AFTER, LATER)],
      lapses: [{ title: 'Lower bound', at: BEFORE }],
    });
    const view = cardSteps(lapsed, NOW);
    expect(view).toMatchObject({ current: 'Check again', lapsed: true });
    expect(marks(lapsed)).toEqual(['done', 'done', 'current', 'ahead']);
    expect(view?.line).toBe(`Missed Lower bound on ${day(BEFORE)} · spaced check opens ${day(AFTER)}`);
  });

  it('counts the forms where a lapse missed several', () => {
    const lapses = [
      { title: 'Upper bound', at: AFTER },
      { title: 'Lower bound', at: BEFORE },
    ];
    const line = cardSteps(status({ state: 'lapsed', checks: [check(BEFORE, AFTER)], lapses }), NOW)?.line;
    expect(line).toBe(`Missed 2 forms since ${day(BEFORE)} · recall 1 form from memory by ${day(AFTER)}`);
  });
});
