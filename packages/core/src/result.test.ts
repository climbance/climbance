import { describe, expect, it } from 'vitest';

import { detailSections, feedbackView, loadSnapshot, parseQuestion, skippedResult, taughtBy, type Result } from './index';

const choice = parseQuestion(
  {
    id: 'x',
    topic: 't',
    sub: 's1',
    kind: 'concept',
    prompt: 'p',
    choices: ['a', 'b', 'c'],
    answer: ['A', 'C'],
    why: ['wa', 'wb', 'wc'],
    explain: 'because',
  },
  'c',
);
const short = parseQuestion(
  { id: 'y', topic: 't', sub: 's1', kind: 'output', prompt: 'p', format: 'short', accept: ['3', 'three'] },
  'c',
);
const open = parseQuestion(
  {
    id: 'z',
    topic: 't',
    sub: 's1',
    kind: 'concept',
    prompt: 'p',
    format: 'card',
    key: ['one', 'two'],
    key_detail: ['why one'],
    traps: ['t0', 't1'],
  },
  'c',
);
const result = (extra: Partial<Result>): Result => ({
  q: choice,
  correct: true,
  guess: false,
  order: [2, 0, 1],
  picked: [],
  reply: '',
  ...extra,
});

describe("an answer's feedback", () => {
  const q = parseQuestion(
    {
      id: 'm',
      topic: 't',
      sub: 's1',
      kind: 'concept',
      prompt: 'p',
      choices: ['a', 'b', 'c'],
      answer: ['A'],
      why: ['wa', 'wb', 'wc'],
      explain: 'because',
      misconception_text: { B: 'b holds', C: 'c holds' },
    },
    'c',
  );
  const detail = { mechanism: 'how', example: '', pitfalls: ['b holds', 'never'], versions: '', diagram: '' };

  it('explains each option at its displayed position, and names the wrong pick and the key', () => {
    // displayed 1=c, 2=a, 3=b: the pick 3 is wrong, 2 is the key
    const view = feedbackView(result({ q, correct: false, picked: [2] }), undefined);
    expect(view.options.map((o) => [o.n, o.why, o.tone, o.label])).toEqual([
      [1, 'wc', null, ''],
      [2, 'wa', 'passed', 'Correct'],
      [3, 'wb', 'wrong', 'Your answer'],
    ]);
  });

  it('names the mistake behind the wrong pick alone', () => {
    const view = feedbackView(result({ q, correct: false, picked: [2] }), undefined);
    expect(view.options.map((o) => o.mistake)).toEqual(['', '', 'The mistake behind it: b holds']);
  });

  it('leaves the shown mistake out of the other misconceptions', () => {
    const view = feedbackView(result({ q: { ...q, detail }, correct: false, picked: [2] }), undefined);
    expect([view.mistakesTitle, view.mistakes]).toEqual(['Other misconceptions', ['never']]);
    expect(feedbackView(result({ q: { ...q, detail } }), undefined).mistakesTitle).toBe('Common misconceptions');
    expect(view.sections.map((x) => x.title)).toEqual(['How it works']);
  });

  it('has no other mistakes where every pitfall was shown', () => {
    const one = { ...detail, pitfalls: ['b holds'] };
    expect(feedbackView(result({ q: { ...q, detail: one }, correct: false, picked: [2] }), undefined).mistakes).toEqual([]);
  });

  it('names no answer of the learner on a skip', () => {
    const view = feedbackView(skippedResult(q, [0, 1, 2]), undefined);
    expect(view.options.map((o) => o.label)).toEqual(['Correct', '', '']);
    expect(view.options.every((o) => !o.mistake)).toBe(true);
  });

  it('states the answer once: the explanation only where the options carry none', () => {
    expect(feedbackView(result({ q }), undefined).explain).toBe('');
    expect(feedbackView(result({ q: { ...q, why: [] } }), undefined).explain).toBe('because');
  });

  it('reads a question with no concept: no mistakes, no sections and no lesson', () => {
    const view = feedbackView(result({ q: { ...q, misconceptions: ['', '', ''] }, correct: false, picked: [2] }), undefined);
    expect([view.options[2].mistake, view.mistakes, view.sections, view.lessons]).toEqual(['', [], [], []]);
  });

  it('says a correct guess is not yet passed', () => {
    expect(feedbackView(result({ guess: true }), undefined).note).toMatch(/^Guessed/);
    expect(feedbackView(result({ correct: false }), undefined).note).toBe('');
  });

  it('shows a typed reply beside every accepted one', () => {
    expect(feedbackView(result({ q: short, reply: '4', correct: false }), undefined).reply).toEqual({
      you: '4',
      accepted: '3, three',
      correct: false,
    });
  });

  it("reads an open question's ticks: points missed, and the traps fallen into first", () => {
    const view = feedbackView(result({ q: open, card: { grade: 'p', missed: [1], traps: [1] } }), undefined);
    expect(view.rows.map((r) => [r.mark, r.label, r.note, r.yours])).toEqual([
      ['✓', '1. one', 'why one', false],
      ['✗', '2. two', '', false],
      ['✗', 'b) t1', '', true],
      ['·', 'a) t0', '', false],
    ]);
  });
});

describe('the detail', () => {
  it('reads only the sections the question carries, in reading order', () => {
    const q = { ...choice, detail: { mechanism: 'm', example: 'e', pitfalls: [], versions: '', diagram: 'd' } };
    expect(detailSections(q).map((x) => x.title)).toEqual(['Diagram', 'How it works', 'Example']);
  });

  it('has no section where the question carries no detail', () => {
    expect(detailSections(choice)).toEqual([]);
  });

  it('reads a diagram that is a markdown table as a table', () => {
    const diagram = '| method | 0 rows |\n|---|---|\n| `first()` | `None` |';
    const q = { ...choice, detail: { mechanism: 'm', example: '', pitfalls: [], versions: '', diagram } };
    expect(detailSections(q)[0]).toEqual({ title: 'Diagram', table: diagram });
  });

  it('reads a diagram that is one Mermaid fence as the seed\'s drawing', () => {
    const diagram = '```mermaid\nflowchart TB\n  a --> b\n```\n';
    const q = { ...choice, detail: { mechanism: 'm', example: '', pitfalls: [], versions: '', diagram } };
    expect(detailSections(q)[0]).toEqual({ title: 'Diagram', mermaid: 'flowchart TB\n  a --> b' });
  });

  it('keeps a drawing whose lines open with a bar as monospace', () => {
    const diagram = '│ a │ b │\n├───┼───┤\n│ 1 │ 2 │';
    const q = { ...choice, detail: { mechanism: 'm', example: '', pitfalls: [], versions: '', diagram } };
    expect(detailSections(q)[0]).toEqual({ title: 'Diagram', code: diagram, wrap: false });
  });
});

describe('the lessons a question links to', () => {
  const lesson = { title: 'Names', file: 'lessons/names.md', teaches: ['s1@1'], needs: [], pretest: 0 };
  const [c] = loadSnapshot({
    format: 6,
    courses: [
      {
        slug: 'c',
        definition: {
          title: 'C',
          pass_ratio: 1,
          kinds: ['concept'],
          topic: [{ slug: 't', optional: false, title: 'T', subs: ['s1'] }],
        },
        questions: [],
        graph: { format: 2, lesson: { names: lesson } },
        lesson_bodies: { names: '# Names\n\n## Name binding\n' },
      },
    ],
  } as never).courses;

  it('links to its own lesson, at the section it names', () => {
    expect(taughtBy({ ...choice, lesson: 'names#name-binding' }, c)).toEqual([
      { course: 'c', slug: 'names', anchor: 'name-binding', title: 'Names › Name binding', note: 'Lesson in s1 · ~1 min', read: false },
    ]);
  });

  it('says which of its lessons are read', () => {
    const done = new Set(['c:names']);
    expect(taughtBy({ ...choice, lesson: 'names' }, c, done)[0]).toMatchObject({ note: 'Lesson in s1 · ~1 min · read', read: true });
  });

  it('otherwise names the lessons teaching its subtopic at its level', () => {
    expect(taughtBy(choice, c).map((x) => x.title)).toEqual(['Names']);
  });
});
