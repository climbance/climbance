import { describe, expect, it } from 'vitest';

import {
  cardNextLine,
  pickView,
  takePick,
  briefParts,
  cardBrief,
  cardNote,
  cardProgress,
  rungAfter,
  problemCards,
  problemFacts,
  problemTried,
  readFailure,
  recallLine,
  revealLabel,
  startCardRun,
  techniqueCards,
  templateView,
  type components,
} from './index';

type ListedCard = components['schemas']['ListedCard'];
type Template = components['schemas']['Template'];

const NOW = Date.parse('2026-11-10T12:00:00Z');

const template = (id: string, extra: Partial<Template> = {}): Template =>
  ({
    id,
    slug: id,
    title: id,
    trigger: '',
    optional: false,
    speedup: false,
    kind: 'code',
    code: '',
    unordered: false,
    cases: [{}],
    ...extra,
  }) as Template;

const card = (slug: string, extra: Partial<ListedCard> = {}, status: Partial<ListedCard['status']> = {}): ListedCard =>
  ({
    id: slug,
    slug,
    technique: slug,
    title: slug,
    trigger: 'When **sorted**',
    family: slug,
    requires: [],
    depth: 0,
    met: false,
    waiting: [],
    ...extra,
    status: {
      started_at: null,
      state: 'not_started',
      next: null,
      ladder: null,
      recall: [],
      last_at: null,
      checks: [],
      probe_left: false,
      lapses: [],
      ...status,
    },
  }) as ListedCard;

describe("a problem's facts", () => {
  it('reads an untouched problem as never attempted', () => {
    expect(problemTried({ attempt_count: 0, solved_count: 0, last_attempt_at: null }, NOW)).toBe('never attempted');
  });

  it('counts the attempts, the solved share and the last attempt', () => {
    expect(problemTried({ attempt_count: 1, solved_count: 1, last_attempt_at: '2026-11-09T12:00:00Z' }, NOW)).toBe(
      '1 attempt · solved once · last tried yesterday',
    );
    expect(problemTried({ attempt_count: 3, solved_count: 0, last_attempt_at: '2026-11-06T12:00:00Z' }, NOW)).toBe(
      '3 attempts · not solved yet · last tried 4 days ago',
    );
  });

  it("offers the cards of the pick's technique, a narrower card counting for its family", () => {
    const cards = [card('dp', { family: 'dp' }), card('knapsack', { family: 'dp' }), card('bfs')];
    expect(problemCards(cards, ['dp', 'bfs'], 'dp').map((one) => one.slug)).toEqual(['dp', 'knapsack']);
    expect(problemCards(cards, ['dp', 'bfs'], null).map((one) => one.slug)).toEqual(['dp', 'knapsack', 'bfs']);
  });

  it('names a missing difficulty, and offers no cards label where no card is offered', () => {
    const facts = problemFacts(
      { difficulty: null, techniques: ['bfs'], attempt_count: 0, solved_count: 0, last_attempt_at: null },
      [card('dp')],
      null,
      NOW,
    );
    expect(facts).toMatchObject({ difficulty: 'no difficulty', techniques: 'bfs', cards: [], cardsLabel: null });
  });
});

describe("a technique's cards", () => {
  it("reads the cards the engine names, in the cards list's order", () => {
    const listed = [card('a'), card('b'), card('c')];
    expect(techniqueCards(listed, [{ slug: 'c' }, { slug: 'a' }]).map((one) => one.slug)).toEqual(['a', 'c']);
  });
});

describe('what a card waits for next', () => {
  it('names the spaced check a card waits for, by where now falls in it', () => {
    const next = {
      kind: 'check' as const,
      template_id: 't',
      opens: '2026-11-08T00:00:00Z',
      owed: '2026-11-10T00:00:00Z',
    };
    const at = (iso: string) => Date.parse(iso);
    expect(cardNextLine(next, at('2026-11-07T00:00:00Z'))).toMatch(/^spaced check opens /);
    expect(cardNextLine(next, at('2026-11-09T00:00:00Z'))).toMatch(/^spaced check open, owed /);
    expect(cardNextLine(next, at('2026-11-11T00:00:00Z'))).toMatch(/^spaced check owed since /);
  });

  it("names a graduated card's next due recall, and reads nothing without one", () => {
    const next = { kind: 'recall' as const, template_id: 't', opens: '2026-11-08T00:00:00Z', owed: null };
    expect(cardNextLine(next, Date.parse('2026-11-01T00:00:00Z'))).toMatch(/^next recall due /);
    expect(cardNextLine(next, Date.parse('2026-11-09T00:00:00Z'))).toMatch(/^recall due since /);
    expect(cardNextLine(null, NOW)).toBeNull();
  });
});

describe("a card's templates", () => {
  it('reads a recall with its hints', () => {
    expect(recallLine(undefined, NOW)).toBe('Never recalled');
    expect(
      recallLine({ template_id: 'x', last_at: '2026-11-10T08:00:00Z', hints: ['notes'], verified: true }, NOW),
    ).toBe('Recalled today · passed · 1 hint');
  });

  it('says a form no case checks is read and never recalled, where the recall press would sit', () => {
    const view = templateView({ cases: [], optional: true, kind: 'procedure', code: 'x\n' }, undefined, NOW);
    expect(view).toMatchObject({
      recallable: false,
      badges: ['optional', 'procedure'],
      status: 'No case checks this form',
    });
    expect(view.unchecked).not.toBeNull();
    const checked = templateView({ cases: [{}] as never, optional: false, kind: 'code', code: 'x\n' }, undefined, NOW);
    expect([checked.recallable, checked.unchecked, checked.status]).toEqual([true, null, 'Never recalled']);
  });

  it('covers a form with its length alone', () => {
    expect(revealLabel('def solve():\n    return 1\n')).toBe('Reveal the form · 2 lines');
  });
});

describe('a failed read', () => {
  it('says the device holds no copy when the network is down', () => {
    expect(readFailure('the cards', 'TypeError: Failed to fetch')).toBe(
      'No connection, and this device holds no copy of the cards.',
    );
    expect(readFailure('the card', '/cards/x 404: gone')).toBe('The card did not load: /cards/x 404: gone');
  });
});

describe("a card's ladder", () => {
  const rung = (id: string, templates: string[], required: boolean, solved = false) => ({
    problem: { id, slug: `title-${id}`, title: id, difficulty: 'easy' },
    templates,
    required,
    solved,
  });
  const studied = (run: boolean) =>
    ({
      card: { templates: [template('t1', { title: 'Lower bound' })] },
      run: run ? { started_at: '2026-11-01T00:00:00Z' } : null,
      rungs: [rung('p1', ['t1'], true, true), rung('p2', [], false)],
      gaps: [{ template_id: 't2', slug: 't2', title: 'Upper bound' }],
      recall: [],
      probes: [],
      waiting: [],
    }) as unknown as components['schemas']['Studied'];

  it("reads a run's progress: the rungs solved, and the rung next", () => {
    const progress = cardProgress(studied(true));
    expect([progress.solved, progress.rungs, progress.next?.problemSlug]).toEqual([1, 2, 'title-p2']);
    // the fixture's template carries its cases, so a recall is offered
    expect(progress.recallable).toBe(true);
  });

  it('offers a skipped rung after every rung not skipped', () => {
    const base = studied(true);
    const rungs = [
      { ...base.rungs[1], required: true, skipped: true },
      { ...base.rungs[1], problem: { ...base.rungs[1].problem, id: 'p3', slug: 'third' } },
    ];
    expect(cardProgress({ ...base, rungs } as typeof base).next?.problemSlug).toBe('third');
  });

  it('offers the opening easy rung before a required one, as the engine does', () => {
    const base = studied(true);
    const medium = (id: string) => ({ ...rung(id, ['t1'], true), problem: { id, slug: `title-${id}`, title: id, difficulty: 'medium' } });
    const rungs = [rung('p-easy', [], false), medium('p-a'), medium('p-b')];
    const ladder = { ...base, rungs } as typeof base;
    expect(cardProgress(ladder).next?.problemSlug).toBe('title-p-easy');
    // once the easy rung is sat, the next is required, and no later rung opens the ladder
    expect(rungAfter(ladder, 'p-easy')?.problemSlug).toBe('title-p-a');
  });

  it('offers after a sitting the next rung other than the problem just sat', () => {
    expect(rungAfter(studied(true), 'p1')?.problemSlug).toBe('title-p2');
    // a failed sitting on the rung next offers the one after it, here none
    expect(rungAfter(studied(true), 'p2')).toBeNull();
    expect(rungAfter(studied(false), 'p1')).toBeNull();
  });

  it('names the technique under the title, and since when a run studies it', () => {
    const one = { ...studied(true), card: { ...studied(true).card, technique: 'binary-search' } };
    expect(cardNote(one, Date.parse('2026-11-01T00:00:00Z'))).toMatch(/^binary-search · studying since /);
    expect(cardNote({ ...one, run: null }, 0)).toBe('binary-search');
  });
});

describe("a card's sections and its run", () => {
  it('reads a brief opening on a heading as its headings alone', () => {
    expect(briefParts('## Core idea\n\nA boundary.').map((one) => one.title)).toEqual(['Core idea']);
  });

  it('reads a brief by its five sections', () => {
    const brief = cardBrief(
      '## Core idea\n\nTwo indexes.\n\n## Mental model\n\n- left\n\n## Decision axes\n\nSize.\n\n## Out of scope\n\nPrefix sums.\n\n## Open\n\nExactly k.',
    );
    expect(brief).toEqual({
      coreIdea: 'Two indexes.',
      mentalModel: '- left',
      decisionAxes: 'Size.',
      outOfScope: 'Prefix sums.',
      open: 'Exactly k.',
      others: [],
    });
  });

  it('reads text before the first heading with the core idea', () => {
    expect(cardBrief('A lead.\n\n## Core idea\n\nThe idea.').coreIdea).toBe('A lead.\n\nThe idea.');
    expect(cardBrief('A lead alone.').coreIdea).toBe('A lead alone.');
  });

  it('keeps a section the five do not name, and leaves an absent one null', () => {
    const brief = cardBrief('## Core idea\n\nIdea.\n\n## Why it is linear\n\nEach index moves forward.');
    expect(brief.others).toEqual([{ id: 'brief-why-it-is-linear', title: 'Why it is linear', text: 'Each index moves forward.' }]);
    expect(brief.outOfScope).toBeNull();
  });

  it('names a refused start rather than reading it as started', async () => {
    const refusing = { POST: () => Promise.resolve({ error: { detail: 'no' } }) } as unknown as Parameters<
      typeof startCardRun
    >[0];
    expect((await startCardRun(refusing, 'dp')).ok).toBe(false);
    const starting = { POST: () => Promise.resolve({ data: {} }) } as unknown as Parameters<typeof startCardRun>[0];
    expect(await startCardRun(starting, 'dp')).toEqual({ ok: true, value: null });
  });
});

describe('the pick', () => {
  const base = {
    probe: false,
    card_slug: 'bs',
    card_title: 'Binary search',
    technique: 'binary-search',
    template_slug: null,
    template_title: null,
    problem_id: null,
    problem_slug: null,
    problem_title: null,
  };

  it('opens a check as the recall of its template', () => {
    const view = pickView({ ...base, rank: 1, act: 'recall', template_slug: 'lower', template_title: 'Lower bound' });
    expect(view.target).toEqual({ kind: 'recall', card: 'bs', template: 'lower' });
    expect(view.note).toBe('Spaced check owed: recall the form from memory · Binary search');
    expect(view.title).toBe('Lower bound');
  });

  it("opens a due review's sitting on the problem, drilled for the card's technique", () => {
    const view = pickView({ ...base, rank: 3, act: 'sitting', problem_id: 'p1', problem_slug: 'ships', problem_title: 'Ships' }, 'Binary search');
    expect(view.target).toEqual({ kind: 'problem', card: 'bs', problem: 'ships', technique: 'binary-search' });
    expect([view.title, view.note]).toEqual(['Ships', 'Review due: a new problem for Binary search.']);
  });

  it("titles a kept card's due recall by the card, and names the form in the note", () => {
    const view = pickView(
      { ...base, card_title: 'Hashing: lookup by key', rank: 3, act: 'recall', template_slug: 'seen', template_title: 'A partner already seen' },
      'Hashing',
    );
    expect([view.title, view.note]).toEqual(['Hashing', 'Review due: recall “A partner already seen” from memory.']);
    expect(view.target).toEqual({ kind: 'recall', card: 'bs', template: 'seen' });
  });

  it('names a probe apart from a rung, and a new card by its title alone', () => {
    expect(
      pickView({ ...base, rank: 4, act: 'sitting', probe: true, problem_id: 'p2', problem_slug: 'x', problem_title: 'X' }).note,
    ).toMatch(/^A probe/);
    const start = pickView({ ...base, rank: 5, act: 'start' });
    expect([start.title, start.note, start.target.kind]).toEqual(['Binary search', 'Start this card', 'card']);
  });

  it('names a rung as the next problem in its card', () => {
    const rung = pickView({ ...base, rank: 4, act: 'sitting', problem_id: 'p3', problem_slug: 'harbour-crane-shifts', problem_title: 'Harbour Crane Shifts' });
    expect([rung.title, rung.note]).toEqual(['Harbour Crane Shifts', 'The next problem in Binary search.']);
  });
});

describe('taking the pick', () => {
  it('sends the pick the board showed, and swallows a refusal', async () => {
    const sent: unknown[] = [];
    const client = {
      POST: async (_path: string, init: { body: unknown }) => {
        sent.push(init.body);
        throw new Error('offline');
      },
    } as unknown as Parameters<typeof takePick>[0];
    const pick = {
      rank: 1 as const,
      act: 'recall' as const,
      probe: false,
      card_slug: 'bs',
      card_title: 'Binary search',
      technique: 'binary-search',
      template_slug: 'lower',
      template_title: 'Lower bound',
      problem_id: null,
      problem_slug: null,
      problem_title: null,
    };
    await expect(takePick(client, pick)).resolves.toBeUndefined();
    expect(sent).toEqual([{ card_slug: 'bs', template_slug: 'lower', problem_id: null }]);
  });
});
