// The API the page screenshots are taken against: invented problems, questions
// and a lesson, so a capture needs no server, no database and no private content.

const USER = 'u-4f9c2a';
// an invented address, which the account menu and the settings name the user by
const ME_EMAIL = 'river.okafor@example.invalid';
const AT = '2026-11-20T10:00:00Z';
// the clock the pages are captured at, so a relative date reads the same every sync
export const NOW = '2026-11-24T12:00:00Z';

const FIRST = [
  ['p-calm', 'Longest Calm Stretch', 'medium', ['sliding-window'], 3, 1],
  ['p-ledger', 'Settle the Ledger', 'easy', ['hashing'], 1, 1],
  ['p-ferry', 'Ferry Loading Order', 'medium', ['greedy', 'sorting'], 2, 0],
  ['p-ridge', 'Highest Ridge Walk', 'hard', ['dynamic-programming'], 0, 0],
  ['p-relay', 'Relay Station Coverage', 'medium', ['binary-search'], 0, 0],
  ['p-orchard', 'Orchard Rows', 'easy', ['prefix-sum'], 0, 0],
  ['p-canal', 'Canal Lock Schedule', 'hard', ['graphs', 'breadth-first-search'], 1, 0],
  ['p-tiles', 'Matching Floor Tiles', 'medium', ['two-pointers', 'sorting'], 0, 0],
  ['p-bells', 'Bell Tower Chimes', 'easy', ['math'], 0, 0],
  ['p-mosaic', 'Mosaic Colour Runs', 'hard', ['dynamic-programming', 'prefix-sum'], 0, 0],
];

// fifty more, so the listing pages: a technique, a difficulty and a record
// cycled by index, attempted on every third and solved on every fifth
const MORE = [
  'Tidal Gauge Peaks', 'Lantern Street Pairs', 'Quarry Block Stacks', 'Signal Fire Chain', 'Granary Shelf Order',
  'Kite String Knots', 'Beacon Hill Paths', 'Mill Wheel Turns', 'Spice Market Scales', 'Harbour Crane Shifts',
  'Glacier Melt Days', 'Copper Wire Splices', 'Ballot Box Tally', 'Vineyard Terrace Rows', 'Pilgrim Route Inns',
  'Clock Gear Teeth', 'Fishing Net Mesh', 'Library Return Slots', 'Weather Vane Turns', 'Bakery Oven Queue',
  'Salt Flat Crossing', 'Paper Crane Folds', 'Night Market Stalls', 'Aqueduct Arch Spans', 'Choir Seat Plan',
  'Lighthouse Keeper Rota', 'Marble Run Drops', 'Ferris Wheel Cabins', 'Archive Box Labels', 'Train Yard Shunts',
  'River Delta Channels', 'Puzzle Box Locks', 'Tea Leaf Grades', 'Dune Buggy Laps', 'Postal Sorting Bins',
  'Bridge Toll Counts', 'Garden Hose Kinks', 'Bee Hive Frames', 'Opera Ticket Rows', 'Bicycle Gear Ratios',
  'Cave Survey Lines', 'Mint Coin Stacks', 'Kayak Rental Slots', 'Rope Ladder Rungs', 'Sundial Shadow Marks',
  'Pottery Kiln Loads', 'Theatre Light Cues', 'Mountain Hut Bunks', 'Sail Loft Patterns', 'Weaver Loom Threads',
];
const CODES = ['sliding-window', 'hashing', 'greedy', 'binary-search', 'prefix-sum', 'two-pointers', 'heap', 'breadth-first-search', 'dynamic-programming', 'stack'];
const BANDS = ['easy', 'medium', 'hard'];
const PROBLEMS = [
  ...FIRST,
  ...MORE.map((title, i) => {
    const attempts = i % 5 === 0 ? 1 + (i % 3) : i % 3 === 0 ? 1 + (i % 4) : 0;
    return [`p-${title.toLowerCase().split(' ')[0]}-${i}`, title, BANDS[(i + Math.floor(i / 3)) % 3], [CODES[(i + Math.floor(i / 5)) % CODES.length]], attempts, i % 5 === 0 ? 1 : 0];
  }),
];
// as the vocabulary names each technique
const NAMES = {
  'sliding-window': 'Sliding window', hashing: 'Hashing', greedy: 'Greedy', sorting: 'Sorting',
  'dynamic-programming': 'Dynamic programming', 'binary-search': 'Binary search', 'prefix-sum': 'Prefix sums',
  graphs: 'Graphs', 'breadth-first-search': 'Breadth-first search', 'two-pointers': 'Two pointers', math: 'Math',
  heap: 'Heap', stack: 'Stack',
};

// each problem's latest attempt, a day apart down the list, so the order reads
const attemptedAt = (i) => new Date(Date.parse(AT) - i * 86_400_000).toISOString();
const row = ([problem_id, title, difficulty, techniques, attempt_count, solved_count], i = 0) => ({
  problem_id, title, difficulty, techniques, attempt_count, solved_count,
  last_attempt_at: attempt_count ? attemptedAt(i) : null,
});
const statusOf = (p) => (p[5] > 0 ? 'solved' : p[4] > 0 ? 'attempted' : 'not-started');

// the listing as the engine answers it, `api/problems.md`: every filter in
// the query, each chip counting what the other filters leave, 25 a page
function listing(query = new URLSearchParams()) {
  const q = (query.get('q') ?? '').trim().toLowerCase();
  const wanted = { difficulty: query.getAll('difficulty'), technique: query.getAll('technique'), status: query.getAll('status') };
  const passes = (p, skip) =>
    (skip === 'difficulty' || !wanted.difficulty.length || wanted.difficulty.includes(p[2])) &&
    (skip === 'technique' || !wanted.technique.length || p[3].some((one) => wanted.technique.includes(one))) &&
    (skip === 'status' || !wanted.status.length || wanted.status.includes(statusOf(p))) &&
    (!q || p[1].toLowerCase().includes(q));
  const indexed = PROBLEMS.map((p, i) => [p, i]);
  const rank = { attempted: 0, 'not-started': 1, solved: 2 };
  const shown = indexed
    .filter(([p]) => passes(p))
    .sort(([a, i], [b, j]) => rank[statusOf(a)] - rank[statusOf(b)] || (statusOf(a) === 'not-started' ? (a[0] < b[0] ? -1 : 1) : i - j));
  const chips = (kind, names, label = (one) => one) =>
    names.map((name) => ({
      name, label: label(name), on: wanted[kind].includes(name),
      count: PROBLEMS.filter((p) => passes(p, kind) && (kind === 'difficulty' ? p[2] === name : kind === 'status' ? statusOf(p) === name : p[3].includes(name))).length,
    }));
  const pages = Math.max(1, Math.ceil(shown.length / 25));
  const page = Math.min(pages, Math.max(1, Number(query.get('page') ?? 1) || 1));
  const tagged = [...new Set(PROBLEMS.flatMap((p) => p[3]))];
  const carried = (name) => PROBLEMS.filter((p) => p[3].includes(name)).length;
  return {
    rows: shown.slice((page - 1) * 25, page * 25).map(([p, i]) => row(p, i)),
    difficulties: chips('difficulty', BANDS),
    tags: chips('technique', tagged.sort((a, b) => carried(b) - carried(a) || (a < b ? -1 : 1)), (one) => NAMES[one] ?? one),
    statuses: chips('status', ['not-started', 'attempted', 'solved']),
    shown: shown.length,
    pickable: wanted.status.length ? shown.length : shown.filter(([p]) => statusOf(p) !== 'solved').length,
    page,
    pages,
  };
}

const author = {
  problems: FIRST.map(([problem_id, title, difficulty, techniques], i) => ({
    problem_id, title, difficulty, techniques,
    target_template: i % 3 === 0 ? null : `${techniques[0]}-core`,
    target_technique: i % 3 === 0 ? techniques[0] : null,
    score: i % 2 ? null : 1200 + i * 110,
    deviation: i % 2 ? null : 140,
    cases: 9 + i,
    retired_reason: null,
    requests: i === 2 ? 1 : 0,
    landed_at: `2026-11-${String(10 + i).padStart(2, '0')}T09:00:00Z`,
    flags: i % 2 ? ['unrated'] : [],
  })),
};

const STATEMENT = `A sensor logs one reading per minute. A stretch of readings is *calm* when its largest and smallest readings differ by at most \`k\`.

Return the length of the longest calm stretch of consecutive readings in \`readings\`. An empty list has no stretch, so return \`0\`.

## Constraints

- \`readings\` holds between 0 and 100,000 integers, each between -10⁹ and 10⁹.
- \`k\` is between 0 and 10⁹.`;

const SAMPLES = [
  [[[4, 6, 5, 9, 8, 8], 2], 3],
  [[[1, 1, 1], 0], 3],
  [[[], 5], 0],
];

const DRAFT = `def solve(readings, k):
    best = 0
    left = 0
    for right in range(len(readings)):
        window = readings[left:right + 1]
        while max(window) - min(window) > k:
            left += 1
            window = readings[left:right + 1]
        best = max(best, right - left)
    return best
`;

// one case of each outcome, so the results strip shows them all
const RUN_CASES = [
  { args: [[4, 6, 5, 9, 8, 8], 2], expected: 3, outcome: 'wrong', returned: 2, elapsed_ms: 1, rule: 'equal' },
  { args: [[1, 1, 1], 0], expected: 3, outcome: 'wrong', returned: 2, elapsed_ms: 1, rule: 'equal' },
  { args: [[], 5], expected: 0, outcome: 'crashed', returned: null, elapsed_ms: null, rule: null,
    error: 'Traceback (most recent call last):\n  File "<solution>", line 6, in solve\nValueError: max() iterable argument is empty' },
  { args: [[7], 0], expected: 1, outcome: 'passed', returned: 1, elapsed_ms: 1, rule: 'equal' },
].map((one, i) => ({ case_id: `c-${i}`, reference: null, reference_error: null, error: null, ...one }));

const testRun = (code) => ({
  run: {
    id: 'r-1', created_at: AT, user_id: USER, problem_id: 'p-calm', sitting_id: null, timer_id: null,
    code, cap_ms: 2000, runner: 'subprocess/cpython-3.15.2',
    // stored as JSON text, served whole in `cases` below
    cases: RUN_CASES.map((one) => ({ ...one, returned: one.outcome === 'wrong' ? JSON.stringify(one.returned) : null })),
  },
  cases: RUN_CASES,
});

// a problem kept out of the listing, solved by its first submission: its long
// title is the one the solved panel wraps
const SOLVED = ['p-spread', 'Longest Stretch of Readings Whose Spread Stays Within the Tolerance', 'medium', ['sliding-window'], 0, 0];
const SOLVED_CODE = `from collections import deque


def solve(readings, k):
    lows, highs = deque(), deque()
    best = left = 0
    for right, value in enumerate(readings):
        while lows and readings[lows[-1]] >= value:
            lows.pop()
        while highs and readings[highs[-1]] <= value:
            highs.pop()
        lows.append(right)
        highs.append(right)
        while readings[highs[0]] - readings[lows[0]] > k:
            left += 1
            if lows[0] < left:
                lows.popleft()
            if highs[0] < left:
                highs.popleft()
        best = max(best, right - left + 1)
    return best
`;
// solved with the timer running, so the heading carries the time to solve,
// and the solve stopped the timer. Submitted on the page, so at its clock
const solvedRead = (id, problem_id, time_to_solve_sec, started_at = new Date(Date.parse(NOW) - (time_to_solve_sec ?? 0) * 1000).toISOString()) => ({
  attempt: {
    id, user_id: USER, problem_id, sitting_id: null, timer_id: time_to_solve_sec === null ? null : 't-1', started_at,
    finished_at: NOW, language: 'python', time_to_solve_sec, solved: true, code: SOLVED_CODE, restored: false,
  },
  timer: time_to_solve_sec === null ? null : { id: 't-1', user_id: USER, problem_id, started_at, stopped_at: NOW, pauses: [] },
  verification: {
    id: `v-${id}`, created_at: NOW, attempt_id: id, cap_ms: 2000, runner: 'subprocess/cpython-3.15.2',
    results: Array.from({ length: 24 }, (_, i) => ({ case_id: `c-${i}`, outcome: 'passed', elapsed_ms: 1, rule: 'equal' })),
  },
  failure: null,
});
// a second long title, solved untimed from the card, so the panel offers the next rung
const SOLVED_RUNG = ['p-gauge', 'Longest Run of Gauge Readings Whose Spread Stays Within the Tolerance', 'medium', ['sliding-window'], 0, 0];
const SOLVES = { [SOLVED[0]]: solvedRead('a-1', SOLVED[0], 1147), [SOLVED_RUNG[0]]: solvedRead('a-2', SOLVED_RUNG[0], null) };

// a card mid-study: six forms, each practised by one or two rungs but one gap and
// the optional hard form; three of four required rungs solved, two probes drawn
const T = { grow: 't-grow', fixed: 't-fixed', count: 't-count', deque: 't-deque', jump: 't-jump', atmost: 't-atmost' };
const CASE = (args, expected) => ({ args, expected, absolute_tolerance: 0, relative_tolerance: 0 });
const form = (id, slug, title, trigger, code, more = {}) => ({
  id, slug, title, trigger, code, notes: null, optional: false, speedup: true, kind: 'code', unordered: false,
  recallable: true, cases: [CASE([[1, 2, 3], 2], 2)], cites: [], ...more,
});
const TEMPLATES = [
  form(T.grow, 'grow-and-shrink', 'Grow the right edge, shrink the left',
    'The longest or shortest run meeting a condition that stays true as the run shrinks.',
    `def longest(items, ok):
    best = 0
    left = 0
    for right in range(len(items)):
        while not ok(items[left:right + 1]):
            left += 1
        best = max(best, right - left + 1)
    return best
`,
    { notes: 'Each index enters once and leaves once, so the loop is linear even with the inner `while`.', cites: ['py/core/sequences'] }),
  form(T.fixed, 'fixed-size', 'Slide a window of fixed size',
    'Every run of exactly `k` items is scored, and the score updates as one item enters and one leaves.',
    `def best_of_size(items, k):
    total = sum(items[:k])
    best = total
    for right in range(k, len(items)):
        total += items[right] - items[right - k]
        best = max(best, total)
    return best
`),
  form(T.count, 'count-by-right-edge', 'Count the windows ending at each right edge',
    'The question counts runs rather than measuring one, and every shorter run inside a valid one is valid too.',
    `def count(items, ok):
    total = 0
    left = 0
    for right in range(len(items)):
        while not ok(items[left:right + 1]):
            left += 1
        total += right - left + 1
    return total
`),
  form(T.deque, 'window-extremes', 'Window extremes with two deques',
    'The condition reads the largest or smallest item in the window, and recomputing it each step is too slow.',
    `from collections import deque

def push(highs, lows, items, right):
    while highs and items[highs[-1]] <= items[right]:
        highs.pop()
    highs.append(right)
    while lows and items[lows[-1]] >= items[right]:
        lows.pop()
    lows.append(right)

def drop(highs, lows, left):
    if highs[0] < left:
        highs.popleft()
    if lows[0] < left:
        lows.popleft()
`),
  form(T.jump, 'jump-past-repeat', 'Jump the left edge past a repeat',
    'The window breaks on a repeated value, and the left edge can jump straight past the earlier copy.',
    `def longest_distinct(items):
    seen = {}
    best = left = 0
    for right, value in enumerate(items):
        if seen.get(value, -1) >= left:
            left = seen[value] + 1
        seen[value] = right
        best = max(best, right - left + 1)
    return best
`),
  form(T.atmost, 'exactly-from-at-most', 'Count exactly k as at most k minus at most k − 1',
    'The question counts windows with **exactly** `k` of something, and only "at most" shrinks cleanly.',
    `1. Write at_most(k): slide the window and add right - left + 1 at each step.
2. Return at_most(k) - at_most(k - 1).
`,
    { optional: true, speedup: false, kind: 'procedure', recallable: false, cases: [] }),
];

const head = (id, title, difficulty, techniques = ['sliding-window']) => ({ id, title, techniques, difficulty, target_template_id: null, status: 'created', retired_reason: null });
const rung = (id, title, difficulty, templates, required, solved, skipped = false) => ({ problem: head(id, title, difficulty), templates, required, solved, skipped });
const RUNGS = [
  rung('p-stall', 'Quietest Market Stall', 'easy', [T.fixed], true, true),
  rung('p-calm', 'Longest Calm Stretch', 'medium', [T.grow, T.deque], true, true),
  rung('p-callsign', 'Longest Call Sign Without a Repeat', 'medium', [T.grow], true, true),
  rung('p-harbour', 'Harbour Crane Shifts', 'hard', [T.deque], true, false),
  rung('p-buoys', 'Buoy Readings Over a Threshold', 'medium', [T.count], false, false),
  rung('p-signal', 'Signal Bursts With Exactly k Peaks', 'medium', [T.atmost, T.count], false, false),
  rung('p-glacier', 'Glacier Melt Windows', 'hard', [T.fixed], false, false, true),
];

const probe = (id, title, difficulty, techniques, attempted, solved = false) => ({
  problem: { ...head(id, title, difficulty, techniques), statement: STATEMENT }, assigned_at: '2026-11-02T09:00:00Z', attempted, solved,
});

const studied = {
  card: {
    id: 'c-window', slug: 'sliding-window', technique: 'sliding-window', module: 'py', title: 'Sliding window',
    description: 'Find the longest or shortest run that meets a condition',
    trigger: 'A **contiguous** run of a list or a string, scored by a condition you can keep up to date as one item enters and one leaves. It replaces trying every start and end, O(n²). If the condition can turn true again as the run grows, as a sum over negative numbers can, use prefix sums instead.',
    brief: `## Core idea

A window is two indexes into one list. The right index moves every step, and the left one moves only when the window breaks the condition. Both only move forward, so the pass is O(n).

## Mental model

- \`left\` is the first index still inside the window, and \`right\` the last. The window is \`items[left:right + 1]\`, never \`items[left:right]\`.
- The state you keep, a sum, a count or a set, describes exactly the items in the window. Update it on every move of either edge, or it drifts.
- Say before coding: *"the window is valid exactly when ___, and shrinking keeps it valid."*

## Decision axes

- **Size.** Fixed at \`k\`, or grown and shrunk by the condition.
- **Answer.** The longest valid window, the shortest, or a count of windows ending at each right edge.
- **State.** A running sum, a counter of values, or two deques when the condition reads the window's extremes.

## Out of scope

A condition that is not monotone in the window's size, such as a sum over negative numbers, is prefix sums. Two indexes that close in from both ends of a sorted list are two pointers.

## Open

**Exactly \`k\`** of something. Exactly is not monotone, since a valid window can grow invalid and become valid again, so the window cannot shrink on it directly.`,
    templates: TEMPLATES,
    selector: { technique: 'sliding-window', difficulty: ['easy', 'medium', 'hard'], size: 7 },
    requires: [],
  },
  run: { id: 'r-window', user_id: USER, card_id: 'c-window', started_at: '2026-11-02T09:00:00Z', probes: [] },
  rungs: RUNGS,
  gaps: [{ template_id: T.jump, slug: 'jump-past-repeat', title: 'Jump the left edge past a repeat' }],
  recall: [
    { template_id: T.grow, last_at: '2026-11-21T18:00:00Z', hints: ['notes'], verified: true },
    { template_id: T.fixed, last_at: '2026-11-18T08:30:00Z', hints: [], verified: true },
    { template_id: T.count, last_at: null, hints: [], verified: false },
    { template_id: T.deque, last_at: '2026-11-23T20:00:00Z', hints: ['notes', 'form'], verified: false },
    { template_id: T.jump, last_at: null, hints: [], verified: false },
  ],
  probes: [
    // solved: the probe the card asks for is done, so none is left
    probe('p-orchard', 'Orchard Rows', 'easy', ['prefix-sum'], true, true),
    probe('p-tiles', 'Matching Floor Tiles', 'medium', ['two-pointers', 'sorting'], false),
  ],
  waiting: [],
  status: {
    started_at: '2026-11-02T09:00:00Z', state: 'acquiring', next: null,
    ladder: { rungs: 7, solved: 3, required: 4, required_solved: 3, gaps: 1 },
    recall: [
      { title: 'Grow the right edge, shrink the left', reading: 'hinted' },
      { title: 'Slide a window of fixed size', reading: 'clean' },
      { title: 'Count the windows ending at each right edge', reading: 'never' },
      { title: 'Window extremes with two deques', reading: 'failed' },
      { title: 'Jump the left edge past a repeat', reading: 'never' },
      { title: 'Count exactly k as at most k minus at most k − 1', reading: 'read' },
    ],
    last_at: '2026-11-23T20:00:00Z', checks: [], probe_left: false, lapses: [],
  },
};

// the card as the problem's page reads it for a rung: the solve is rung 3 of 4,
// the last required one, and the card then waits for its first spaced check
const studiedRung = (solved) => ({
  ...studied,
  rungs: [
    rung('p-stall', 'Quietest Market Stall', 'easy', [T.fixed], true, true),
    rung('p-calm', 'Longest Calm Stretch', 'medium', [T.grow, T.deque], true, true),
    rung(SOLVED_RUNG[0], SOLVED_RUNG[1], 'medium', [T.deque], true, solved),
    rung('p-harbour', 'Harbour Crane Shifts', 'hard', [T.deque], false, false),
  ],
  status: solved
    ? { ...studied.status, state: 'consolidating', ladder: { rungs: 4, solved: 3, required: 3, required_solved: 3, gaps: 0 }, checks: [{ kind: 'check', template_id: 't-deque', opens: '2026-11-27T12:00:00Z', owed: '2026-11-29T12:00:00Z' }] }
    : { ...studied.status, ladder: { rungs: 4, solved: 2, required: 3, required_solved: 2, gaps: 0 } },
});

// the card list as a board solve reads it: the problem's card, not started
const listedWindow = {
  slug: 'sliding-window', technique: 'sliding-window', module: 'py', title: 'Sliding window',
  description: 'Find the longest or shortest run that meets a condition', trigger: studied.card.trigger, requires: [],
  family: 'sliding-window', topic_id: 'other', suggestion_rank: null,
  status: { ...studied.status, state: 'not_started', started_at: null, ladder: null, checks: [] },
  ability: null, depth: 0, met: true, in_progress: false, waiting: [],
};

// a submission as the problem's list reads it back
const submissionRow = (made) => ({
  attempt_id: made.attempt.id, finished_at: made.attempt.finished_at ?? AT, solved: made.attempt.solved,
  passed: (made.verification.results ?? []).filter((one) => one.outcome === 'passed').length,
  cases: (made.verification.results ?? []).length, outcome: null,
  time_to_solve_sec: made.attempt.time_to_solve_sec ?? null, timed: made.attempt.time_to_solve_sec != null,
  current: true, assistance: null, reviewed: false,
});

const question = (id, topic, sub, prompt, choices, answer, extra = {}) => ({
  id, topic, sub, level: 0, kind: 'principle', prompt, choices, answer,
  explain: extra.explain ?? null, why: extra.why ?? null, ...extra,
});

const snapshot = {
  format: 6,
  rules: {
    fsrs: {
      desired_retention: 0.9, enable_fuzzing: false, learning_steps_minutes: [1, 10], mastered_stability_days: 21,
      maximum_interval: 36500, relearning_steps_minutes: [10], version: 6,
      parameters: [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542],
    },
    levels: { 0: 'Foundation', 1: 'Associate', 2: 'Professional', 3: 'Expert' },
  },
  courses: [
    {
      slug: 'ai-eng',
      definition: {
        title: 'AI Engineering', pass_ratio: 0.8, kinds: ['principle'], code_kinds: [], code_lang: 'python',
        topic: [{ slug: 'retrieval', title: 'Retrieval', subs: ['chunking', 'ranking'], sub_titles: { chunking: 'Chunking documents', ranking: 'Ranking results' } }],
      },
      questions: [
        question('ai-chunk-1', 'retrieval', 'chunking', 'A retriever returns half a table split across two chunks. Which change keeps the table whole?', ['Split on headings and keep a table inside one chunk.', 'Halve the chunk size.', 'Raise the number of chunks returned.'], ['A']),
        question('ai-chunk-2', 'retrieval', 'chunking', 'Chunks overlap by 50 tokens. What does the overlap protect?', ['A sentence cut at a chunk boundary.', 'The order of the chunks.', 'The size of the index.'], ['A']),
        question('ai-chunk-3', 'retrieval', 'chunking', 'Which chunk carries the most context for its embedding?', ['One headed by its section title.', 'One cut at a fixed character count.', 'One holding a single sentence.'], ['A']),
        question('ai-rank-1', 'retrieval', 'ranking', 'Recall at 20 is high, but the right passage is rarely first. What does a reranker change?', ['The order of the passages already retrieved.', 'Which passages are retrieved.', 'The size of each passage.'], ['A']),
        question('ai-rank-2', 'retrieval', 'ranking', 'A reranker reads each query beside each passage. Why does it run on 20 passages, not the whole index?', ['Each pair costs one model call.', 'It cannot read short passages.', 'The index holds no text.'], ['A']),
      ],
      graph: {
        format: 2, needs: {}, match_up_to: 1,
        lesson: { 'why-split': { title: 'Why documents are split', file: 'lessons/why-split.md', minutes: 3, teaches: ['chunking@0'], needs: [], pretest: 0 } },
      },
      lesson_bodies: {
        'why-split': 'A retriever returns passages, not documents, so each document is split into chunks before it is embedded.',
      },
    },
    {
      slug: 'py',
      definition: {
        title: 'Python', pass_ratio: 0.8, kinds: ['principle', 'output'], code_kinds: ['output'], code_lang: 'python',
        topic: [{ slug: 'core', title: 'Core language', subs: ['sequences', 'functions', 'windows'], sub_titles: { sequences: 'Lists and slices', functions: 'Functions and scope', windows: 'Sliding windows' }, sub_techniques: { windows: ['sliding-window'] } }],
      },
      questions: [
        question('py-slice-1', 'core', 'sequences', 'What does this print?', ['[2, 3]', '[2, 3, 4]', '[1, 2, 3]'], ['A'], {
          kind: 'output', code: 'xs = [1, 2, 3, 4]\nprint(xs[1:3])\n', lesson: 'slicing#a-slice-stops-before-its-end',
          explain: 'A slice includes its start index and stops before its end index.',
          why: ['The slice takes indexes 1 and 2.', 'Index 3 is the end, which a slice leaves out.', 'Index 0 is before the start.'],
        }),
        question('py-slice-2', 'core', 'sequences', 'Which expression copies a list `xs` into a new list?', ['`xs[:]`', '`xs`', '`xs[0]`'], ['A'], { lesson: 'slicing' }),
        question('py-win-1', 'core', 'windows', 'A window holds a running sum. Which step keeps the sum right when the left edge moves?', ['Subtract the item leaving the window.', 'Recompute the sum of the window.', 'Add the item at the new left edge.'], ['A']),
        question('py-fn-1', 'core', 'functions', 'A function assigns to `total` without `global`. Where does `total` live?', ['In the function\'s own scope.', 'In the module\'s scope.', 'In the caller\'s scope.'], ['A']),
      ],
      graph: {
        format: 2, needs: { functions: ['sequences'] }, match_up_to: 1,
        lesson: { slicing: { title: 'Lists and slices', file: 'lessons/slicing.md', minutes: 3, teaches: ['sequences@0'], needs: [], pretest: 1 } },
      },
      lesson_bodies: {
        slicing: `A list holds values in order, and an index names a position from 0.

## A slice stops before its end

\`xs[start:end]\` returns a new list from \`start\` up to, but not including, \`end\`.

\`\`\`python
xs = [10, 20, 30, 40]
print(xs[1:3])  # [20, 30]
\`\`\`

- Leaving out \`start\` begins at 0.
- Leaving out \`end\` runs to the last item.
- \`xs[:]\` copies the whole list.

## A negative index counts from the end

\`xs[-1]\` is the last item, and \`xs[-2:]\` the last two.
`,
      },
    },
  ],
};

// the Algorithms module Overview's Fundamentals row reads, in its two scenarios alone
const ALGO_IDS = ['algo-inv-1', 'algo-inv-2', 'algo-inv-3', 'algo-cost-1', 'algo-cost-2', 'algo-cost-3', 'algo-ds-1', 'algo-ds-2'];
const algoCourse = {
  slug: 'algo',
  definition: {
    title: 'Algorithms', pass_ratio: 0.8, kinds: ['principle'], code_kinds: [], code_lang: 'python',
    topic: [{ slug: 'basics', title: 'Basics', subs: ['correctness', 'cost', 'structures'], sub_titles: { correctness: 'Correctness', cost: 'Cost', structures: 'Data structures' } }],
  },
  questions: ALGO_IDS.map((id, n) =>
    question(id, 'basics', ['correctness', 'cost', 'structures'][Math.min(2, Math.floor(n / 3))], `Invented question ${n + 1}?`, ['The right answer.', 'A wrong answer.', 'Another wrong answer.'], ['A'])),
  graph: { format: 2, needs: {}, match_up_to: 1, lesson: {} },
  lesson_bodies: {},
};
const withAlgo = (one) => ({ ...one, courses: [...one.courses, algoCourse] });

// a recall of the first form, run with one case of each outcome and a hint taken, before its
// spaced check opens
const RECALLED = 'grow-and-shrink';
const prompted = {
  template_slug: RECALLED,
  title: TEMPLATES[0].title,
  trigger: TEMPLATES[0].trigger,
  signature: 'def longest(items, ok):',
  templates: TEMPLATES.map(({ slug, title, optional, recallable }) => ({ slug, title, optional, recallable })),
  check_opens: '2026-11-27T12:00:00Z',
  // the longest run of items `ok` accepts
  cases: [
    { args: [[1, 2, 3, 9, 4], 'x < 5'], expected: 3 },
    { args: [[7, 1, 1, 7], 'x < 5'], expected: 2 },
    { args: [[], 'x < 5'], expected: 0 },
    { args: [[4, 4, 4], 'x < 5'], expected: 3 },
  ],
};
// what the user typed: the form with its window's right edge left off, so the
// comparison has two lines to mark. A press cannot type, so the run carries it
const TYPED = `def longest(items, ok):
    best = 0
    left = 0
    for right in range(len(items)):
        while not ok(items[left:right]):
            left += 1
        best = max(best, right - left)
    return best
`;
const recallRun = (code) => ({
  id: 'ra-1', created_at: NOW, user_id: USER, card_id: 'c-window', template_id: T.grow, code,
  cap_ms: 2000, runner: 'subprocess/cpython-3.15.2', hints: ['notes'],
  results: [
    { case_id: '0', outcome: 'passed', returned: null, elapsed_ms: 1, rule: 'equal' },
    { case_id: '1', outcome: 'wrong', returned: '1', elapsed_ms: 1, rule: 'equal' },
    { case_id: '2', outcome: 'timeout', returned: null, elapsed_ms: 2000, rule: null },
    { case_id: '3', outcome: 'crashed', returned: null, elapsed_ms: null, rule: null,
      error: 'Traceback (most recent call last):\n  File "<recall>", line 5, in longest\nIndexError: list index out of range' },
  ],
});

// a recall of the fifth form that passes every case with no hint, after its
// spaced check opened
const PASSED = TEMPLATES[4];
const passedPrompt = {
  ...prompted,
  template_slug: PASSED.slug,
  title: PASSED.title,
  trigger: PASSED.trigger,
  signature: 'def longest_distinct(items):',
  check_opens: '2026-11-20T12:00:00Z',
  cases: [
    { args: [[1, 2, 1, 3]], expected: 3 },
    { args: [[]], expected: 0 },
    { args: [[5, 5, 5]], expected: 1 },
  ],
};
const passedRun = {
  id: 'ra-2', created_at: NOW, user_id: USER, card_id: 'c-window', template_id: T.jump, code: PASSED.code,
  cap_ms: 2000, runner: 'subprocess/cpython-3.15.2', hints: [],
  results: [0, 1, 2].map((at) => ({ case_id: String(at), outcome: 'passed', returned: null, elapsed_ms: 1, rule: 'equal' })),
};

// Algorithms' overview after some practice: a spaced recall picked, and a rung
// and a new card offered under it
const pickOf = (rank, act, more) => ({
  rank, act, probe: false, card_slug: 'sliding-window', card_title: 'Sliding window', technique: 'sliding-window',
  template_slug: null, template_title: null, problem_id: null, problem_title: null, ...more,
});
const board = {
  rows: [], ungrouped: 0, excluded: 0, acted: true, in_progress: [], next: [], more: 0,
  pick: pickOf(3, 'recall', { template_slug: RECALLED, template_title: TEMPLATES[0].title }),
  offers: [
    pickOf(4, 'sitting', { problem_id: 'p-calm', problem_title: 'Longest Calm Stretch' }),
    pickOf(5, 'start', { card_slug: 'two-pointers', card_title: 'Two pointers: indices moved by comparison', technique: 'two-pointers' }),
  ],
};

// Algorithms' overview at a first visit and with two cards underway: an
// invented catalogue, each card's row as the engine lists it
const LISTED = [
  ['hashing', 'Hashing: lookup by key', 'data-structures', [], 'Replace a repeated scan with one lookup in a set or map'],
  ['two-pointers', 'Two pointers: indices moved by comparison', 'searching-ordering', [], 'Move two indexes by comparing the items they point to'],
  ['prefix-sum', 'Prefix sums: ranges as differences of totals', 'sequences-strings', [], "Get any range's total by subtracting two running totals"],
  ['breadth-first-search', 'Breadth-first search: distance in edges', 'graphs-trees', [], 'Find the fewest steps between nodes in an unweighted graph'],
  ['binary-search', 'Binary search', 'searching-ordering', [], 'Find the point where a condition turns from false to true'],
  ['stack', 'Stack: the most recent open item', 'data-structures', [], 'Match each item with the most recent one still open'],
  ['sliding-window', 'Sliding window', 'sequences-strings', ['hashing'], 'Find the longest or shortest run that meets a condition'],
  ['monotonic-stack', 'Monotonic stack', 'data-structures', ['stack'], 'Find the next larger or smaller element for every element'],
  ['heap', 'Heap: the extreme of a changing set', 'data-structures', [], 'Get the smallest or largest item while the set changes'],
  ['depth-first-search', 'Depth-first search: reach everything, one branch at a time', 'graphs-trees', [], 'Reach everything you can, one branch at a time'],
  ['dp-1d-linear', 'DP: 1-D linear and rolling', 'dynamic-programming', [], 'Build each answer from the last few answers'],
  ['dp-knapsack-01', 'DP: knapsack, 0/1 and unbounded', 'dynamic-programming', ['dp-1d-linear'], 'Choose items to hit a target or get the most from a budget'],
  ['union-find', 'Union-find (DSU)', 'graphs-trees', [], 'Merge groups and check whether two items are connected'],
  ['greedy', 'Greedy: commit to the safe choice', 'other', [], 'Take the best choice now, when it never hurts later'],
];
const unstarted = { started_at: null, state: 'not_started', next: null, ladder: null, recall: [], last_at: null, checks: [], probe_left: false, lapses: [] };
const listedCard = ([slug, title, topic_id, requires, description], more = {}) => ({
  slug, technique: slug, module: 'algo', title, description, trigger: description, requires, family: slug, topic_id,
  suggestion_rank: null, status: unstarted, ability: null, depth: requires.length, met: false, in_progress: false,
  waiting: [], next_step: null, next_step_order: null, continue_studying: false,
  // the ladder a start would draw, on a card not started alone
  rungs: more.status?.started_at ? null : 5 + (slug.length % 5), ...more,
});
const ranked = (cards, slugs) => cards.map((card) => ({ ...card, suggestion_rank: slugs.includes(card.slug) ? slugs.indexOf(card.slug) + 1 : null }));
const firstCards = ranked(
  LISTED.map((one) => listedCard(one, one[3].length ? { waiting: one[3].map((slug) => ({ slug, title: slug })) } : {})),
  ['hashing', 'two-pointers', 'prefix-sum', 'breadth-first-search'],
);
const windowStep = pickOf(4, 'sitting', { problem_id: 'p-harbour', problem_title: 'Harbour Crane Shifts' });
const underwayCards = ranked(
  LISTED.map((one) => {
    if (one[0] === 'sliding-window')
      return listedCard(one, {
        status: { ...studied.status, ladder: { rungs: 7, solved: 3, required: 4, required_solved: 3, gaps: 1 } },
        in_progress: true, continue_studying: true, next_step: windowStep, next_step_order: 0, met: false,
      });
    if (one[0] === 'two-pointers')
      return listedCard(one, {
        status: {
          ...unstarted, started_at: '2026-11-10T09:00:00Z', state: 'consolidating', last_at: '2026-11-21T09:00:00Z',
          ladder: { rungs: 6, solved: 6, required: 4, required_solved: 4, gaps: 0 },
          checks: [{ kind: 'check', template_id: 't-close', opens: '2026-11-30T09:00:00Z', owed: '2026-12-04T09:00:00Z' }],
        },
        in_progress: true, continue_studying: true, met: true,
      });
    if (one[0] === 'hashing')
      return listedCard(one, {
        status: {
          ...unstarted, started_at: '2026-10-01T09:00:00Z', state: 'graduated', last_at: '2026-11-01T09:00:00Z',
          ladder: { rungs: 5, solved: 5, required: 3, required_solved: 3, gaps: 0 },
          next: { kind: 'recall', template_id: 't-seen', opens: '2026-12-20T09:00:00Z', owed: null },
        },
        met: true,
      });
    return listedCard(one, one[3].length && one[3][0] !== 'hashing' ? { waiting: one[3].map((slug) => ({ slug, title: slug })) } : {});
  }),
  ['prefix-sum', 'binary-search', 'breadth-first-search', 'stack'],
);
// the same catalogue once Hashing, kept, has a review due: the pick serves it,
// and Continue studying lists it first. Greedy is kept with nothing due
const hashingReview = pickOf(3, 'recall', {
  card_slug: 'hashing', card_title: LISTED[0][1], technique: 'hashing',
  template_slug: 'complement-lookup', template_title: 'A partner already seen',
});
const reviewCards = underwayCards.map((card) =>
  card.slug === 'hashing'
    ? { ...card, status: { ...card.status, next: { ...card.status.next, opens: '2026-11-22T09:00:00Z' } }, continue_studying: true, next_step: hashingReview, next_step_order: 0 }
    : card.slug === 'sliding-window' ? { ...card, next_step_order: 1 }
    : card.slug === 'greedy' ? { ...card, met: true, status: { ...underwayCards.find((one) => one.slug === 'hashing').status, started_at: '2026-09-01T09:00:00Z', last_at: '2026-10-20T09:00:00Z' } }
    : card,
);
// the Graph view's catalogue: four linked groups, one card building on two
// cards a column apart, seven cards with no links, a card at each stage and
// two suggestions
const GRAPH_SUMMARIES = {
  'dp-1d-linear': 'Build each answer from the last few answers',
  'dp-framing': 'Name the state, the choice and the order before writing code',
  'monotonic-stack': 'Find the next larger or smaller element for every element',
  'bitmask-dp': 'Carry a set of chosen items as the bits of one number',
  'digit-dp': 'Count the numbers up to a bound, one digit at a time',
  'dp-knapsack-01': 'Choose items to hit a target or get the most from a budget',
  'interval-dp': 'Solve each range from the ranges inside it',
  'sequence-dp': 'Compare two sequences prefix by prefix',
  'tree-dp': "Combine each subtree's answers at its root",
  'breadth-first-search': 'Find the fewest steps between nodes in an unweighted graph',
  'depth-first-search': 'Reach everything you can, one branch at a time',
  'bellman-ford': 'Find shortest paths when an edge may be negative or weigh 0 or 1',
  'topological-sort': 'Order tasks so each comes after everything it depends on',
  sorting: 'Put the items in order first, so the rest is a scan',
  backtracking: 'Try each choice, and undo it when it leads nowhere',
  greedy: 'Take the best choice now, when it never hurts later',
  'union-find': 'Merge groups and check whether two items are connected',
  heap: 'Get the smallest or largest item while the set changes',
  dijkstra: 'Find shortest paths when every edge weighs zero or more',
  prim: 'Join every node at the least total edge weight',
  'tree-traversal': 'Visit every node of a tree in a chosen order',
  'binary-search-tree': 'Keep keys in order under inserts and lookups',
  'binary-search': 'Find the point where a condition turns from false to true',
  hashing: 'Replace a repeated scan with one lookup in a set or map',
  'linked-list': 'Relink nodes in place instead of copying',
  'prefix-sum': "Get any range's total by subtracting two running totals",
  'sliding-window': 'Find the longest or shortest run that meets a condition',
  stack: 'Match each item with the most recent one still open',
  'two-pointers': 'Move two indexes by comparing the items they point to',
};
const GRAPH_LISTED = [
  ['dp-1d-linear', 'DP: 1-D linear and rolling', 'dynamic-programming', []],
  ['dp-framing', 'DP: the framing procedure', 'dynamic-programming', ['dp-1d-linear']],
  ['monotonic-stack', 'Monotonic stack', 'data-structures', ['dp-1d-linear']],
  ['bitmask-dp', 'Bitmask DP', 'dynamic-programming', ['dp-framing']],
  ['digit-dp', 'Digit DP', 'dynamic-programming', ['dp-framing']],
  ['dp-knapsack-01', 'DP: knapsack, 0/1 and unbounded', 'dynamic-programming', ['dp-framing']],
  ['interval-dp', 'Interval DP', 'dynamic-programming', ['dp-framing']],
  ['sequence-dp', 'Sequence DP', 'dynamic-programming', ['dp-framing']],
  ['tree-dp', 'Tree DP', 'dynamic-programming', ['dp-framing', 'breadth-first-search']],
  ['breadth-first-search', 'Breadth-first search', 'graphs-trees', []],
  ['depth-first-search', 'Depth-first search', 'graphs-trees', []],
  ['bellman-ford', 'Bellman-Ford and 0-1 BFS', 'graphs-trees', ['breadth-first-search']],
  ['topological-sort', 'Topological sort', 'graphs-trees', ['breadth-first-search', 'depth-first-search']],
  ['sorting', 'Sorting', 'searching-ordering', []],
  ['backtracking', 'Backtracking', 'other', ['sorting']],
  ['greedy', 'Greedy', 'other', ['sorting']],
  ['union-find', 'Union-find (DSU)', 'graphs-trees', ['sorting']],
  ['heap', 'Heap', 'data-structures', []],
  ['dijkstra', 'Dijkstra', 'graphs-trees', ['heap']],
  ['prim', 'Prim', 'graphs-trees', ['heap']],
  ['tree-traversal', 'Tree traversal', 'graphs-trees', []],
  ['binary-search-tree', 'Binary search tree', 'data-structures', ['tree-traversal']],
  ['binary-search', 'Binary search', 'searching-ordering', []],
  ['hashing', 'Hashing', 'data-structures', []],
  ['linked-list', 'Linked list', 'data-structures', []],
  ['prefix-sum', 'Prefix sums', 'sequences-strings', []],
  ['sliding-window', 'Sliding window', 'sequences-strings', []],
  ['stack', 'Stack', 'data-structures', []],
  ['two-pointers', 'Two pointers', 'searching-ordering', []],
].map(([slug, title, topic, requires]) => [slug, title, topic, requires, GRAPH_SUMMARIES[slug]]);
const ladder = (solved) => ({ rungs: 6, solved, required: 4, required_solved: Math.min(4, solved), gaps: 0 });
const GRAPH_STATUS = {
  // Learn, Wait, Check, Kept, and a kept card whose form slipped
  'breadth-first-search': { ...unstarted, started_at: '2026-11-18T09:00:00Z', state: 'acquiring', last_at: '2026-11-23T09:00:00Z', ladder: ladder(2) },
  'dp-1d-linear': {
    ...unstarted, started_at: '2026-11-08T09:00:00Z', state: 'consolidating', last_at: '2026-11-20T09:00:00Z', ladder: ladder(6),
    checks: [{ kind: 'check', template_id: 't-roll', opens: '2026-11-28T09:00:00Z', owed: '2026-12-02T09:00:00Z' }],
  },
  sorting: {
    ...unstarted, started_at: '2026-11-01T09:00:00Z', state: 'consolidating', last_at: '2026-11-12T09:00:00Z', ladder: ladder(6),
    checks: [{ kind: 'check', template_id: 't-merge', opens: '2026-11-22T09:00:00Z', owed: '2026-11-27T09:00:00Z' }],
  },
  hashing: {
    ...unstarted, started_at: '2026-10-01T09:00:00Z', state: 'graduated', last_at: '2026-11-01T09:00:00Z', ladder: ladder(6),
    next: { kind: 'recall', template_id: 't-seen', opens: '2026-12-20T09:00:00Z', owed: null },
  },
  heap: {
    ...unstarted, started_at: '2026-09-20T09:00:00Z', state: 'lapsed', last_at: '2026-11-21T09:00:00Z', ladder: ladder(6),
    lapses: [{ title: 'Push, then pop the smallest', at: '2026-11-21T09:00:00Z' }],
  },
};
const graphCards = ranked(
  GRAPH_LISTED.map((one) =>
    GRAPH_STATUS[one[0]] ? listedCard(one, { status: GRAPH_STATUS[one[0]], in_progress: true, met: true }) : listedCard(one),
  ),
  ['two-pointers', 'depth-first-search'],
);
const boards = {
  'review-due': { ...board, pick: hashingReview, offers: [], cards: reviewCards },
  'first-visit': { ...board, acted: false, pick: pickOf(5, 'start', { card_slug: 'two-pointers', card_title: LISTED[1][1], technique: 'two-pointers' }), offers: [], cards: firstCards },
  underway: { ...board, pick: windowStep, offers: [], cards: underwayCards },
  'card-graph': { ...board, pick: windowStep, offers: [], cards: graphCards },
};
// the same card before it is started: no run, no rung solved
const unstartedWindow = {
  ...studied, run: null, gaps: [], recall: [], probes: [], status: unstarted,
  rungs: RUNGS.map((one) => ({ ...one, solved: false, skipped: false })),
};
// the hero's card at a first visit: a ladder opening on two easy rungs
const hashingRung = (id, title, difficulty) => rung(id, title, difficulty, [], true, false);
const studiedHashing = {
  ...studied,
  card: { ...studied.card, id: 'c-hashing', slug: 'hashing', technique: 'hashing', title: LISTED[0][1], description: LISTED[0][4], templates: [] },
  run: null,
  rungs: [
    hashingRung('p-ledger', 'Duplicate Ledger Entries', 'easy'),
    hashingRung('p-badge', 'Two Badges That Sum to the Gate Code', 'easy'),
    hashingRung('p-anagram', 'Anagram Shelves', 'medium'),
  ],
  gaps: [], recall: [], probes: [], status: unstarted,
};

// AI Engineering's overview, one state per picture: the device's copy of the
// log and the task listing each scenario serves
const TASK = (setting, more) => ({
  id: `t-${setting.split(' ')[0].toLowerCase()}`, variant_id: null, kind: 'retrieval', setting,
  documents: 120, visible: 12, hidden: 40, open_sitting_id: null, best_hidden: null, passed: false,
  open_attempts: 0, bar: 0.7, ...more,
});
const TASKS = [TASK('Saltmarsh Ferries'), TASK('Calder Valley Library'), TASK('Brightwell Clinic', { kind: 'extraction' })];
const ago = (minutes) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString().replace('.000Z', '+00:00');
let line = 0;
const answer = (id, minutes, ok = true) => ({ kind: 'attempt', client_id: `f-${++line}`, device: 'web-fixture', t: ago(minutes), course: 'ai-eng', id, ok });
// two answers ten minutes apart take a question past its learning steps, so it is not due
const held = (id, minutes) => [answer(id, minutes + 10), answer(id, minutes)];
const read = { kind: 'lesson', client_id: 'f-read', device: 'web-fixture', t: ago(3000), course: 'ai-eng', lesson: 'why-split', status: 'done' };
const AI_IDS = ['ai-chunk-1', 'ai-chunk-2', 'ai-chunk-3', 'ai-rank-1', 'ai-rank-2'];
const SCENARIOS = {
  'ai-review': {
    records: [read, answer('ai-chunk-1', 1500, false), answer('ai-chunk-2', 4000), answer('ai-chunk-3', 4300, false)],
    tasks: [TASK('Saltmarsh Ferries', { open_sitting_id: 's-1', open_attempts: 3, best_hidden: 0.62 }), ...TASKS.slice(1)],
  },
  'ai-task': {
    records: [],
    tasks: [TASK('Saltmarsh Ferries', { open_sitting_id: 's-1', open_attempts: 3, best_hidden: 0.62 }), ...TASKS.slice(1)],
  },
  'ai-done': {
    records: [read, { kind: 'setting', client_id: 'f-limit', device: 'web-fixture', t: ago(5000), name: 'new_per_day', n: 2 }, ...held('ai-chunk-1', 180), ...held('ai-chunk-2', 150)],
    tasks: TASKS,
  },
  'ai-nothing': {
    records: [read, ...AI_IDS.flatMap((id) => held(id, 1400))],
    tasks: [TASK('Saltmarsh Ferries', { passed: true, best_hidden: 0.78 }), ...TASKS.slice(1)],
  },
  'ai-loading': { records: [], tasks: TASKS },
  // two of the module's questions answered, one of them due again
  underway: { records: [{ ...answer('algo-inv-1', 3000), course: 'algo' }, { ...answer('algo-cost-1', 2000, false), course: 'algo' }], tasks: TASKS },
};

// the review-due overview reads the module's answers as the underway one does
SCENARIOS['review-due'] = SCENARIOS.underway;

// the Fundamentals pictures: Algorithms and a fuller Python, three topics and
// two lessons, served to the `fund-` scenarios alone so the other pictures keep
// their snapshot
const choose = (right, ...wrong) => [right, ...wrong];
const pyFull = {
  slug: 'py',
  definition: {
    title: 'Python', pass_ratio: 0.8, kinds: ['principle'], code_kinds: [], code_lang: 'python',
    topic: [
      { slug: 'core', title: 'Core language', subs: ['sequences', 'functions'], sub_titles: { sequences: 'Lists and slices', functions: 'Functions and scope' } },
      { slug: 'lookup', title: 'Dictionaries, sets and what a lookup costs as the collection grows', subs: ['dicts', 'sets'], sub_titles: { dicts: 'Dictionaries', sets: 'Sets' } },
      { slug: 'errors', title: 'Errors', subs: ['exceptions'], sub_titles: { exceptions: 'Raising and catching' } },
    ],
  },
  questions: [
    question('py-seq-1', 'core', 'sequences', 'What does `[1, 2, 3, 4][1:3]` return?', choose('`[2, 3]`', '`[2, 3, 4]`', '`[1, 2, 3]`'), ['A']),
    question('py-seq-2', 'core', 'sequences', 'Which expression copies a list `xs` into a new list?', choose('`xs[:]`', '`xs`', '`xs[0]`'), ['A']),
    question('py-seq-3', 'core', 'sequences', 'What does `xs[-1]` name?', choose('The last item.', 'The first item.', 'An error.'), ['A']),
    question('py-fn-1', 'core', 'functions', 'A function assigns to `total` without `global`. Where does `total` live?', choose("In the function's own scope.", "In the module's scope.", "In the caller's scope."), ['A']),
    question('py-fn-2', 'core', 'functions', 'When is a default argument such as `items=[]` evaluated?', choose('Once, when the function is defined.', 'On every call.', 'Never.'), ['A']),
    question('py-fn-3', 'core', 'functions', 'What does a function with no `return` statement return?', choose('`None`', '`0`', 'Its last value.'), ['A']),
    question('py-dict-1', 'lookup', 'dicts', 'How long does looking up a key in a dictionary take on average?', choose('Constant time.', 'Time linear in its size.', 'Logarithmic time.'), ['A']),
    question('py-dict-2', 'lookup', 'dicts', 'Which value can be a dictionary key?', choose('A tuple of numbers.', 'A list.', 'A dictionary.'), ['A']),
    question('py-set-1', 'lookup', 'sets', 'What does `len({1, 1, 2})` return?', choose('`2`', '`3`', '`1`'), ['A']),
    question('py-set-2', 'lookup', 'sets', 'Which test is faster on a large collection?', choose('`x in a_set`', '`x in a_list`', 'Both take the same time.'), ['A']),
    question('py-exc-1', 'errors', 'exceptions', 'Which clause runs whether or not an exception was raised?', choose('`finally`', '`else`', '`except`'), ['A']),
    question('py-exc-2', 'errors', 'exceptions', 'What does a bare `raise` inside `except` do?', choose('Raises the caught exception again.', 'Raises a new `Exception`.', 'Does nothing.'), ['A']),
  ],
  graph: {
    format: 2, needs: { functions: ['sequences'] }, match_up_to: 1,
    lesson: {
      slicing: { title: 'Lists and slices', file: 'lessons/slicing.md', minutes: 3, teaches: ['sequences@0'], needs: [], pretest: 1 },
      lookups: { title: 'What a lookup costs', file: 'lessons/lookups.md', minutes: 4, teaches: ['dicts@0', 'sets@0'], needs: [], pretest: 0 },
      keys: { title: 'What can be a key', file: 'lessons/keys.md', minutes: 2, teaches: ['dicts@0'], needs: ['lesson:lookups'], pretest: 0 },
    },
  },
  lesson_bodies: {
    slicing: snapshot.courses.find((one) => one.slug === 'py').lesson_bodies.slicing,
    lookups: 'A dictionary finds a key by its hash, so a lookup does not read the other keys.\n\nA list has no hash to go by. Testing `x in a_list` reads the items one by one, so the time grows with the list.',
    keys: 'A key must keep its hash for as long as it sits in the dictionary.\n\n## Hashable values\n\nNumbers, strings and tuples of them never change, so each keeps its hash. A list can change after it is stored, so Python refuses it as a key.',
  },
};
const fundamentals = { ...snapshot, courses: [algoCourse, pyFull] };
const pyAnswer = (id, minutes, ok = true) => ({ ...answer(id, minutes, ok), course: 'py' });
const pyHeld = (id, minutes) => [pyAnswer(id, minutes + 10), pyAnswer(id, minutes)];
// answered twice three weeks ago and again ten days later: held for weeks, so not due
const pyKept = (id) => [pyAnswer(id, 30000), pyAnswer(id, 29990), pyAnswer(id, 15000)];
const pyRead = { kind: 'lesson', client_id: 'f-slicing', device: 'web-fixture', t: ago(6000), course: 'py', lesson: 'slicing', status: 'done' };
const lookupsRead = { kind: 'lesson', client_id: 'f-lookups', device: 'web-fixture', t: ago(1000), course: 'py', lesson: 'lookups', status: 'done' };
// Lists and slices passed and its lesson read, Functions and scope answered
// and due, Dictionaries' first lesson read, Algorithms not started
SCENARIOS['fund-first'] = { records: [], tasks: TASKS };
SCENARIOS['fund-underway'] = {
  records: [pyRead, lookupsRead, ...['py-seq-1', 'py-seq-2', 'py-seq-3'].flatMap(pyKept), ...pyHeld('py-fn-1', 3000), pyAnswer('py-fn-2', 1500, false), pyAnswer('py-fn-3', 2000)],
  tasks: TASKS,
};
// the day's two reviews answered again this morning, and the day's limit of
// two new questions met by two answered today
SCENARIOS['fund-done'] = {
  records: [
    { kind: 'setting', client_id: 'f-limit', device: 'web-fixture', t: ago(9000), name: 'new_per_day', n: 2 },
    pyRead, ...['py-seq-1', 'py-seq-2', 'py-seq-3'].flatMap(pyKept),
    pyAnswer('py-fn-1', 3000), pyAnswer('py-fn-1', 200), pyAnswer('py-fn-2', 2900), pyAnswer('py-fn-2', 190),
    ...pyHeld('py-fn-3', 160), ...pyHeld('py-exc-1', 140),
  ],
  tasks: TASKS,
};

// one scenario per hero state with its own words: `web-app/pages/knowledge/home/`
const stint = (minutes, more) => ({ kind: 'session', client_id: `f-${++line}`, device: 'web-fixture', t: ago(minutes), ...more });
const skipped = (course, topic) => stint(9000, { mode: 'baseline', score: 0, n: 0, course, topic, level: 0 });
const paused = (course) => ({ kind: 'status', client_id: `f-${++line}`, device: 'web-fixture', t: ago(9000), course, status: 'paused' });
// Lists and slices kept, every baseline test skipped: a new question in Algorithms comes first
SCENARIOS['fund-new'] = {
  records: [pyRead, ...['py-seq-1', 'py-seq-2', 'py-seq-3'].flatMap(pyKept), skipped('algo', 'basics'), skipped('py', 'core')],
  tasks: TASKS,
};
// Algorithms left out of daily study, and the slicing lesson's one pretest
// question answered: the lesson comes before the rest of its subtopic
SCENARIOS['fund-lesson'] = { records: [paused('algo'), ...pyKept('py-seq-1')], tasks: TASKS };
// Python's Core language baseline test taken 30 days ago, so the delayed test opens Continue
const DELAYED = 30 * 24 * 60;
SCENARIOS['fund-delayed'] = {
  records: [
    stint(DELAYED, { mode: 'baseline', score: 3, n: 4, course: 'py', topic: 'core', level: 0 }),
    ...['py-seq-1', 'py-seq-2', 'py-fn-1', 'py-fn-2'].map((id, i) => ({ ...pyAnswer(id, DELAYED + 4 - i, i !== 3), measure: 'baseline' })),
    ...['py-seq-1', 'py-seq-2', 'py-seq-3'].flatMap(pyKept),
  ],
  tasks: TASKS,
};
// a limit of one new question a day, met five minutes ago: the question's
// ten-minute step is all the queue holds
SCENARIOS['fund-ahead'] = {
  records: [
    { kind: 'setting', client_id: 'f-limit', device: 'web-fixture', t: ago(9000), name: 'new_per_day', n: 1 },
    skipped('py', 'core'), pyAnswer('py-seq-1', 5),
  ],
  tasks: TASKS,
};

const SINCE = ['answers', 'stints', 'module_status_changes', 'focuses', 'lesson_marks', 'certification_exams', 'setting_changes', 'limit_raises', 'module_orders'];

// the snapshot a production build's pictures read: no AI Engineering module,
// since that section is not launched
const launched = { ...snapshot, courses: snapshot.courses.filter((one) => one.slug !== 'ai-eng') };

// answers one request, or returns null for one the fixtures do not hold
// `memory` is the page's own: a submission made on it is read back. `dev` is
// the build's dev mode
export function respond(method, path, body, scenario = null, memory = {}, { dev = true, query } = {}) {
  const route = `${method} ${path}`;
  const state = SCENARIOS[scenario] ?? { records: [], tasks: TASKS };
  if (route === 'GET /api/ai-tasks') return state.tasks;
  if (route === 'GET /api/me') return { user_id: USER, email: ME_EMAIL, author: true, accounts: [{ provider: 'google', email: ME_EMAIL }] };
  // this browser and an invented phone, which the settings count
  if (route === 'GET /api/devices') return [
    { id: 'd-1', kind: 'browser', name: 'Chrome on macOS', created_at: '2026-10-01T09:00:00Z', last_used_at: '2026-12-05T09:00:00Z', current: true },
    { id: 'd-2', kind: 'app', name: 'Pixel-8', created_at: '2026-10-03T09:00:00Z', last_used_at: '2026-12-04T19:00:00Z', current: false },
  ];
  // both providers configured and no dev login, as a deployed engine offers
  if (route === 'GET /api/sign-in') return { providers: ['google', 'github'], dev_login: null };
  const served = dev ? snapshot : launched;
  if (route === 'GET /api/knowledge/snapshot' && scenario?.startsWith('fund-')) return fundamentals;
  if (route === 'GET /api/knowledge/snapshot') return boards[scenario] ? withAlgo(served) : served;
  if (route === 'POST /api/knowledge/sync')
    return { user_id: USER, stored: 0, known: 0, refused: [], records: state.records, cursor: body?.since ?? Object.fromEntries(SINCE.map((k) => [k, 0])) };
  if (route === 'GET /api/problems') return listing(query);
  if (route === 'GET /api/random-problem') {
    const [first] = listing(query).rows.filter((one) => query?.getAll('status').length || one.solved_count === 0);
    return { problem_id: first?.problem_id ?? null };
  }
  if (route === 'GET /api/cards') return boards[scenario]?.cards ?? (scenario === 'practised' ? [listedWindow] : []);
  if (route === 'GET /api/cards/hashing') return studiedHashing;
  if (route === 'GET /api/cards/sliding-window')
    return scenario === 'rung' ? studiedRung(Boolean(memory.solved)) : scenario === 'unstarted' ? unstartedWindow : studied;
  if (route === 'GET /api/board') return boards[scenario] ?? board;
  if (route === `GET /api/cards/sliding-window/recall/${RECALLED}`) return prompted;
  if (route === `POST /api/cards/sliding-window/recall/${RECALLED}`) return recallRun(TYPED);
  if (route === `POST /api/cards/sliding-window/recall/${RECALLED}/practice`) {
    const { hints, ...run } = recallRun(body?.code ?? '');
    return { ...run, id: 'rp-1' };
  }
  if (route === `GET /api/cards/sliding-window/recall/${PASSED.slug}`) return passedPrompt;
  if (route === `POST /api/cards/sliding-window/recall/${PASSED.slug}`) return passedRun;
  if (route === `GET /api/cards/sliding-window/recall/${PASSED.slug}/hints/form`) return { hint: 'form', text: PASSED.code };
  if (route === `GET /api/cards/sliding-window/recall/${RECALLED}/hints/form`) return { hint: 'form', text: TEMPLATES[0].code };
  if (route === `GET /api/cards/sliding-window/recall/${RECALLED}/hints/notes`) return { hint: 'notes', text: 'Grow `right` every step; shrink `left` only while the run breaks the condition.' };
  if (route === 'GET /api/author') return { groups: [['inbox'], ['questions', 'lessons', 'cards', 'problems'], ['product', 'generation', 'spend']], waiting: 2 };
  if (route === 'GET /api/author/problems') return author;
  const problem = /^\/api\/problems\/([^/]+)(\/[a-z-]+)?$/.exec(path);
  const one = problem && [...PROBLEMS, SOLVED, SOLVED_RUNG].find((p) => p[0] === problem[1]);
  const solved = one && SOLVES[one[0]];
  if (solved && method === 'POST' && problem[2] === '/submissions') {
    memory.solved = true;
    return solved;
  }
  if (one && method === 'GET' && problem[2] === '/submissions') return memory.solved ? [submissionRow(solved)] : [];
  const opened = Object.values(SOLVES).find((each) => route === `GET /api/attempts/${each.attempt.id}`);
  if (opened) return { ...opened, current: true, reviewed: false };
  if (one && method === 'GET' && !problem[2]) return { ...row(one), retired: false };
  // the board's solve was timed: its clock runs until the solve stops it at
  // the heading's 19:07
  const timed = one?.[0] === SOLVED[0];
  if (one && route.endsWith('/statement'))
    return {
      title: one[1], statement: STATEMENT, signature: 'def solve(readings, k):', samples: SAMPLES.map(([args]) => args),
      cases: 24,
      elapsed_sec: timed ? 1147 : null,
      timer: timed ? { id: 't-1', user_id: USER, problem_id: one[0], started_at: AT, stopped_at: null, pauses: [] } : null,
    };
  if (one && route.endsWith('/carry'))
    return { code: solved ? SOLVED_CODE : DRAFT, at: AT, solved_at: null, solving_open: false, solved_closes_at: null, solved_code: null, run_started_at: null };
  if (one && method === 'POST' && problem[2] === '/test-runs') return testRun(body?.code ?? DRAFT);
  // a timer started on the page, 19 minutes in so the clock reads as one that ran
  if (one && method === 'POST' && problem[2] === '/timer')
    return { timer: { id: 't-1', user_id: USER, problem_id: one[0], started_at: AT, stopped_at: null, pauses: [] }, elapsed_sec: 19 * 60 + 7 };
  return null;
}
