import { describe, expect, it } from 'vitest';

import { cardCounts, cardItems, continuing, keptCards, stageRows, easyLine, heroNote, firstCard, firstVisit, fundamentalsRow, nextPart, overviewSuggestions, type components } from './index';

type ListedCard = components['schemas']['ListedCard'];
type BoardPick = components['schemas']['BoardPick'];

const NOW = Date.parse('2026-11-10T12:00:00Z');
const STARTED = '2026-11-01T09:00:00Z';

const step = (extra: Partial<BoardPick>): BoardPick =>
  ({
    rank: 4,
    act: 'sitting',
    probe: false,
    card_slug: 'a',
    card_title: 'a',
    technique: 'a',
    template_slug: null,
    template_title: null,
    problem_id: null,
    problem_title: null,
    ...extra,
  }) as BoardPick;

const card = (slug: string, extra: Partial<ListedCard> = {}, status: Partial<ListedCard['status']> = {}): ListedCard =>
  ({
    slug,
    technique: slug,
    module: 'algo',
    title: slug,
    description: null,
    trigger: 'When **sorted**. Then more.',
    family: slug,
    requires: [],
    depth: 0,
    met: false,
    in_progress: false,
    waiting: [],
    next_step: null,
    next_step_order: null,
    continue_studying: false,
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

const ladder = { rungs: 8, solved: 0, required: 3, required_solved: 0, gaps: 0 };
const learning = (extra: Partial<ListedCard> = {}) =>
  card('learning', extra, { started_at: STARTED, state: 'acquiring', ladder });

describe("a card's row", () => {
  const check = (opens: string) => ({ kind: 'check' as const, template_id: 't', opens, owed: null });
  const done = { ...ladder, solved: 6, rungs: 6, required_solved: 3 };

  it('reads a card not started by its name, its problems, its summary and what it builds on', () => {
    const [item] = cardItems([card('a', { title: 'Hashing: lookup by key', requires: ['b'], rungs: 7 })], NOW);
    expect(item).toMatchObject({ name: 'Hashing', problems: '7 problems', summary: 'Lookup by key', requires: ['b'], started: null });
  });

  it('counts no problems on a card not started whose ladder holds none', () => {
    expect(cardItems([card('a', { rungs: 0 })], NOW)[0].problems).toBeNull();
  });

  it('reads a card in Learn by its next rung, with the rungs solved on the right', () => {
    const [item] = cardItems([learning({ next_step: step({ problem_title: 'One Required Trade' }), rungs: 9 })], NOW);
    expect(item.started).toMatchObject({ line: 'Next: One Required Trade', count: '0 of 8 rungs' });
    expect(item.problems).toBeNull();
  });

  it('leaves line 2 blank on a card in Learn with no next step, and keeps the count', () => {
    expect(cardItems([learning()], NOW)[0].started).toMatchObject({ line: null, count: '0 of 8 rungs' });
  });

  it('reads a card in Wait by the day its check opens', () => {
    const waiting = card('w', {}, { started_at: STARTED, state: 'consolidating', ladder: done, checks: [check('2026-11-16T09:00:00Z')] });
    const [item] = cardItems([waiting], NOW);
    expect(item.started).toMatchObject({ line: 'Check opens in 6 days', count: '6 of 6 rungs' });
    expect(item.started?.steps.current).toBe('Wait');
  });

  it('reads a card in Check by its open check, with the rungs solved', () => {
    const open = card('c', { next_step: step({ rank: 1, act: 'recall', template_title: 'Two-sum map' }) },
      { started_at: STARTED, state: 'consolidating', ladder: { ...done, rungs: 5, solved: 5 }, checks: [check(STARTED)] });
    const [item] = cardItems([open], NOW);
    expect(item.started).toMatchObject({ line: 'Next: recall Two-sum map', count: '5 of 5 rungs' });
    expect(item.started?.steps.current).toBe('Check');
  });

  it('reads a lapsed card as a card in Check', () => {
    const lapsed = card('l', { next_step: step({ rank: 1, act: 'recall', template_title: 'Two-sum map' }) },
      { started_at: STARTED, state: 'lapsed', ladder: { ...done, rungs: 5, solved: 5 }, checks: [check(STARTED)] });
    expect(cardItems([lapsed], NOW)[0].started).toMatchObject({ line: 'Next: recall Two-sum map', count: '5 of 5 rungs' });
  });

  it('reads a kept card with nothing due by when it was last studied, with no count', () => {
    const kept = card('k', {}, { started_at: STARTED, state: 'graduated', ladder: done, last_at: '2026-11-07T12:00:00Z' });
    const [item] = cardItems([kept], NOW);
    expect(item.started).toMatchObject({ line: 'Last studied 3 days ago', count: null });
    expect(item.started?.steps.current).toBe('Kept');
  });

  it('reads a kept card with a review due by its review alone', () => {
    const kept = card('k', { next_step: step({ rank: 3, act: 'recall', template_title: 'Two-sum map' }) },
      { started_at: STARTED, state: 'graduated', ladder: done });
    expect(cardItems([kept], NOW)[0].started).toMatchObject({ line: 'Review due: Two-sum map', count: null });
  });

  it('keeps a long name whole beside what it builds on', () => {
    const title = 'Monotonic stack with a sentinel over a circular array: next greater';
    const [item] = cardItems([card('m', { title, requires: ['a', 'b'], rungs: 12 })], NOW);
    expect(item).toMatchObject({ name: 'Monotonic stack with a sentinel over a circular array', problems: '12 problems', requires: ['a', 'b'] });
  });

  it('counts the days to the check, and gives its date past two weeks', () => {
    const opening = (opens: string) =>
      nextPart(card('w', {}, { started_at: STARTED, state: 'consolidating', checks: [check(opens)] }), NOW);
    expect(opening('2026-11-10T18:00:00Z')).toBe('Check opens today');
    expect(opening('2026-11-11T12:00:00Z')).toBe('Check opens tomorrow');
    expect(opening('2026-11-24T12:00:00Z')).toBe('Check opens in 14 days');
    expect(opening('2026-11-25T12:00:00Z')).toBe('Check opens 25 Nov');
  });

  it('prefers a new problem a card in Wait offers to the day its check opens', () => {
    const waiting = card('w', { next_step: step({ probe: true, problem_title: 'Harbour Lights' }) },
      { started_at: STARTED, state: 'consolidating', checks: [check('2026-11-14T09:00:00Z')] });
    expect(nextPart(waiting, NOW)).toBe('Next: Harbour Lights');
  });
});

describe('Continue studying', () => {
  it('lists the flagged cards in the pick\'s order, those with nothing to do last', () => {
    const cards = [
      card('idle', { continue_studying: true }, { last_at: '2026-11-09T09:00:00Z' }),
      card('second', { continue_studying: true, next_step_order: 2 }),
      card('kept', { continue_studying: true, next_step_order: 0 }),
      card('older', { continue_studying: true }, { last_at: '2026-11-02T09:00:00Z' }),
      card('fresh'),
    ];
    expect(continuing(cards).map((one) => one.slug)).toEqual(['kept', 'second', 'idle', 'older']);
  });
});

describe('Kept', () => {
  it('lists the kept cards with nothing due, by title; a due one is left to Continue studying', () => {
    const kept = (slug: string, extra: Partial<ListedCard> = {}) => card(slug, extra, { started_at: STARTED, state: 'graduated' });
    const due = kept('due', { continue_studying: true, next_step_order: 0 });
    const cards = [kept('zeta'), learning(), kept('alpha'), card('fresh'), due];
    expect(keptCards(cards).map((one) => one.slug)).toEqual(['alpha', 'zeta']);
    expect(continuing(cards).map((one) => one.slug)).toContain('due');
  });
});

describe('a first visit', () => {
  it('is any visit before a card is started, whatever was solved', () => {
    expect(firstVisit([card('a'), card('b')])).toBe(true);
    expect(firstVisit([card('a'), learning()])).toBe(false);
  });

  it('starts on Hashing, else on the first suggestion', () => {
    const cards = [card('b', { suggestion_rank: 2 }), card('hashing'), card('c', { suggestion_rank: 1 })];
    expect(firstCard(cards)?.slug).toBe('hashing');
    expect(firstCard(cards.filter((one) => one.slug !== 'hashing'))?.slug).toBe('c');
    expect(firstCard([card('d')])).toBeNull();
  });

  it('counts the easy rungs the ladder opens on', () => {
    const rung = (difficulty: string | null) => ({ problem: { difficulty } }) as never;
    expect(easyLine([rung('easy'), rung('easy'), rung('medium'), rung('easy')])).toBe('The first two problems are easy.');
    expect(easyLine([rung('easy'), rung('hard')])).toBe('The first problem is easy.');
    expect(easyLine([rung('medium'), rung('easy')])).toBeNull();
    expect(easyLine([])).toBeNull();
  });
});

describe("the first visit's hero note", () => {
  const rung = (difficulty: string) => ({ problem: { difficulty } }) as never;

  it('ends the description with a full stop only before the easy sentence', () => {
    expect(heroNote('Count and look up in constant time', [rung('easy')])).toEqual([
      'Count and look up in constant time.',
      'The first problem is easy.',
    ]);
    expect(heroNote('Count and look up in constant time', [rung('hard')])).toEqual(['Count and look up in constant time']);
    expect(heroNote('Count and look up in constant time', null)).toEqual(['Count and look up in constant time']);
    expect(heroNote('Ends already.', [rung('easy')])[0]).toBe('Ends already.');
  });
});

describe("Overview's suggestions", () => {
  it("lists the Cards page's first three, without the hero's card", () => {
    const cards = [1, 2, 3, 4].map((rank) => card(`s${rank}`, { suggestion_rank: rank }));
    expect(overviewSuggestions([card('started'), ...cards], 's1').map((one) => one.slug)).toEqual(['s2', 's3', 's4']);
    expect(overviewSuggestions(cards, null).map((one) => one.slug)).toEqual(['s1', 's2', 's3']);
  });

  it('is empty once no suggestion is left', () => {
    expect(overviewSuggestions([card('hashing', { suggestion_rank: 1 })], 'hashing')).toEqual([]);
  });
});

describe("Overview's Fundamentals row", () => {
  const row = { c: { slug: 'algo' }, view: { title: 'Next up: Cost', detail: '0/3 passed' }, total: 8, toReview: 0, passed: 0 } as never;
  const board = (answered: boolean) =>
    ({ coreQuestions: () => [{ course: 'algo' }], attempts: () => (answered ? [{}] : []) }) as never;

  it('offers a refresher before the first answer: the question count alone, no bar', () => {
    expect(fundamentalsRow(board(false), row)).toEqual({
      title: 'Algorithms Fundamentals',
      note: 'Short questions on correctness, cost and data structures, if you want a refresher.',
      stats: [{ value: 8, label: 'questions' }],
      progress: null,
    });
  });

  it('shows the progress once answered, and due only when some are due', () => {
    const begun = fundamentalsRow(board(true), row);
    expect([begun.note, begun.stats, begun.progress]).toEqual([
      'Next up: Cost · 0/3 passed',
      [{ value: 8, label: 'questions' }],
      { value: 0, total: 8 },
    ]);
    const due = fundamentalsRow(board(true), { ...(row as object), toReview: 2 } as never);
    expect(due.stats).toEqual([{ value: 2, label: 'due' }, { value: 8, label: 'questions' }]);
  });
});

describe('the right column', () => {
  it('explains the four stages, each with the marks filled up to it', () => {
    const rows = stageRows();
    expect(rows.map((one) => one.steps.current)).toEqual(['Learn', 'Wait', 'Check', 'Kept']);
    expect(rows.map((one) => one.steps.steps.filter((step) => step.mark !== 'ahead').length)).toEqual([1, 2, 3, 4]);
  });

  it('counts each card at its stage, a kept card with a review due among the kept', () => {
    const check = { kind: 'check' as const, template_id: 't', opens: '2026-11-14T09:00:00Z', owed: null };
    const cards = [
      card('fresh'),
      learning(),
      card('waiting', {}, { started_at: STARTED, state: 'consolidating', checks: [check] }),
      card('open', {}, { started_at: STARTED, state: 'consolidating', checks: [{ ...check, opens: STARTED }] }),
      card('lapsed', {}, { started_at: STARTED, state: 'lapsed', checks: [check] }),
      card('kept', { continue_studying: true, next_step: step({ rank: 3 }) }, { started_at: STARTED, state: 'graduated' }),
    ];
    const counts = cardCounts(cards, NOW);
    expect(counts).toEqual({ total: 6, kept: 1, learning: 1, waiting: 1, checking: 2, notStarted: 1 });
    expect(counts.kept + counts.learning + counts.waiting + counts.checking + counts.notStarted).toBe(counts.total);
  });

  it('counts every card in Wait as waiting', () => {
    const check = { kind: 'check' as const, template_id: 't', opens: '2026-11-14T09:00:00Z', owed: null };
    const waiting = ['a', 'b'].map((slug) => card(slug, {}, { started_at: STARTED, state: 'consolidating', checks: [check] }));
    expect(cardCounts(waiting, NOW)).toMatchObject({ waiting: 2, learning: 0, checking: 0, kept: 0, notStarted: 0 });
  });
});
