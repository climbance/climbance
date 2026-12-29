// what the practice pages, the navigation and the shared presses say: the
// web app adds the look alone, and reads each sentence from here

// the sections the navigation names: `web-app/pages/shell/`
export const SECTION_ALGORITHMS = 'Algorithms';
export const SECTION_KNOWLEDGE = 'Fundamentals';
export const SECTION_AI_ENGINEERING = 'AI Engineering';
export const ALGORITHMS_PROBLEMS = { label: 'Problems', href: '/algorithms/problems' } as const;
export const ALGORITHMS_MENU = [
  { label: 'Overview', href: '/algorithms' },
  ALGORITHMS_PROBLEMS,
  { label: 'Cards', href: '/algorithms/cards' },
] as const;
// where the app opens, and where the logo leads
export const APP_HOME = ALGORITHMS_MENU[0].href;
// the trail over a detail page's title, named for a screen reader
export const BREADCRUMB = 'Breadcrumb';
// the Knowledge section's first tab, before its modules
export const KNOWLEDGE_HOME_TAB = { label: 'Overview', href: '/knowledge' } as const;
export const ALGORITHMS_FOUNDATIONS = `${SECTION_ALGORITHMS} ${SECTION_KNOWLEDGE}`;
export const BROWSE_PROBLEMS = 'Browse problems';
export const PICK_ACTION = { problem: 'Solve the problem', recall: 'Recall the form', card: 'Continue technique' } as const;

// the way back, named by the page it returns to
export const BACK_BOARD = 'Algorithms overview';
export const BACK_PROBLEMS = 'Problems';
export const BACK_CARDS = 'Cards';
export const BACK_KNOWLEDGE = SECTION_KNOWLEDGE;
export const BACK_SIGN_IN = 'Sign in';

// what a page loads, as its loading and failed readings name it
export const OF = {
  board: 'the board',
  cards: 'the cards',
  card: 'the card',
  candidates: 'the candidates',
  technique: 'the technique',
  problems: 'the problems',
  problem: 'the problem',
  submissions: 'the submissions',
  submission: 'the submission',
  recall: 'the form to recall',
  claim: 'the claim',
  settings: 'the settings',
  signIn: 'the sign-in',
  module: 'the module',
  lesson: 'the lesson',
  subtopic: 'the subtopic',
  exam: 'the test',
  queue: 'the queue',
  author: 'the author pages',
  lab: 'the lab',
  labs: 'the labs',
} as const;

export const COPY = 'Copy';

// the author area
export const AUTHOR_TITLE = 'Author';

// the learner's lab: `web-app/pages/lab/`
export const LAB = 'Lab';
export const LAB_LINE = 'Build and run your own AI lab.';
export const LAB_START = {
  last: 'Last used',
  challenges: 'Challenges',
  earlier: 'Earlier labs',
  draft: 'draft',
  goal: 'Goal:',
  start: 'Start',
  proceed: 'Continue',
  again: 'Start again',
  used: (when: string) => `Used ${when}`,
  finished: 'finished',
  // in the lab, over what follows
  reached: 'Challenge finished.',
  next: 'Next challenge',
  done: 'Every challenge is finished',
} as const;
export const LAB_WORDS = {
  // what a challenge asks for, over the canvas
  goal: 'Goal',
  system: 'System',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  tidy: 'Tidy',
  // whether a value slides along its connection
  movement: 'Movement',
  // the side panel, holding the part selected on the canvas
  panel: 'Part',
  choose: 'Choose a function or a value to open it.',
  part: {
    input: (name: string) => `Input ${name}`,
    worker: (name: string) => `Function ${name}`,
    output: (name: string) => `Output of ${name}`,
    answer: () => 'Answer',
  } satisfies Record<string, (name: string) => string>,
  rename: (name: string) => `Rename ${name}`,
  // of the field a function is renamed in
  name: 'Name of the function',
  // on a mistake in a call to a model, over the code
  marks: {
    noTier: (written: string) => `There is no ${written} model. Use 'small' or 'large'.`,
    missing: "Add tier='small' or tier='large'.",
    byName: (written: string) => `Write tier=${written}.`,
    noImport: (line: string) => `Add: ${line}`,
  },
  // of the models a function's code can call
  uses: (tiers: string[]) => `can call the ${tiers.join(' and the ')} model`,
  failed: 'failed',
  // of a function's required inputs without a connection, by name
  unconnected: (inputs: string[]) => `no connection to ${inputs.join(', ')}`,
  // of the inputs a connection still names and the code no longer has
  loose: (inputs: string[]) => `the code has no input ${inputs.join(', ')}`,
  // beside the pointer while a connection is pulled: what letting go does
  pull: {
    start: 'Pull to connect',
    connects: (input: string) => `Connect to ${input}`,
    answers: 'Connect to the answer',
    replaces: (name: string) => `Replace the line from ${name}`,
    deletes: 'Delete the line',
    stays: 'Leave the line as it was',
    same: 'Already connected',
    full: 'No empty input here',
    loop: 'This would make a loop',
    noInput: 'Only a function can give the answer',
    gone: 'The code no longer has this input',
    adds: (input: string) => `Add an input called ${input}`,
    broken: 'The first line of its code has to be fixed before it can take an input',
    undecided: 'Choose a version of its code before it can take an input',
  },
  // of a new part on the canvas
  place: {
    function: 'Function',
    start: 'Place a function',
    // beside a connection let go there, and of the menu that opens
    here: 'Choose what to place here',
    // of a function let go on a connection
    inserts: (from: string, to: string) => `Insert between ${from} and ${to}`,
    noInput: 'This function has no input, so it cannot be inserted',
  },
  fixed: "The lab's inputs and the Answer cannot be removed.",
  uncopied: "The lab's inputs and the Answer cannot be copied.",
  // of what an input of a function, or the Answer, receives from
  source: {
    group: 'Connections',
    // beside the function the Answer comes from
    answer: 'receives from',
    none: 'None',
    of: (input: string, source: string | null) => `${input} receives from ${source ?? 'nothing'}`,
  },
  copies: (name: string) => `Copy ${name}`,
  removes: (name: string) => `Remove ${name}`,
  // of the inputs a connection waits for the code to have
  waiting: {
    pointed: 'Apply the code to connect',
    named: (inputs: string[]) => `apply the code to connect ${inputs.join(', ')}`,
  },
  rewired: 'Another device changed this connection, so your change was not made. The page now shows the saved one.',
  edited: { worker: 'edited, not applied', input: 'edited, not sent' },
  selected: 'selected',
  // whether the account holds the part as the page shows it
  saved: { saved: 'Saved', saving: 'Saving…', unsaved: 'Not saved yet: kept in this browser' },
  // two devices edited one part
  conflict: {
    says: (name: string) => `${name} was changed on another device.`,
    choose: (name: string) => `Choose a version of ${name}`,
    other: 'The saved version',
    mine: 'Keep mine',
    theirs: 'Use the saved one',
  },
  // makes a function's draft the code requests run
  apply: 'Apply',
  reapply: 'The function changed on another device, and the page now shows it. Apply it again.',
  // back to the applied code, or to code that ran before
  discard: 'Discard',
  undo: 'Undo',
  // of the latest change on the canvas, or of none
  undoes: (change: string | null) => (change ? `Undo ${change}` : 'Nothing to undo'),
  redoes: (change: string | null) => (change ? `Redo ${change}` : 'Nothing to redo'),
  versions: 'Versions',
  listing: 'Loading…',
  // of a new function, before a request
  version: (number: number, when: string) => `Version ${number} · ${number === 1 ? 'first' : when}`,
  refreshed: 'The lab changed on another device, and the page now shows it. Send the request again.',
  send: 'Send the request',
  sending: 'The system is working…',
  cancel: 'Cancel',
  // ends the simulated waiting of the running request
  fastForward: 'Fast-forward',
  elapsed: (seconds: number) => `${seconds.toFixed(1)} simulated s`,
  notJson: 'This input has to be JSON.',
  empty: 'Send the request to see what each function receives and returns.',
  answer: 'Answer',
  // in place of the answer, by the state of a request that has none
  unanswered: {
    running: 'Not finished yet.',
    failed: 'No answer: a function failed.',
    cancelled: 'No answer: the request was cancelled.',
    interrupted: 'No answer: the server stopped the request. Send it again.',
  },
  code: 'Code that ran',
  inputs: 'Inputs',
  output: 'Output',
  notReached: 'Did not run.',
  // of a function a request left out, by the names of its unconnected inputs
  idle: {
    missing: (name: string, inputs: string[]) =>
      `${name} has no connection to its input${inputs.length > 1 ? 's' : ''} ${inputs.join(', ')}.`,
    waits: (name: string, cause: string) => `${name} needs a value from ${cause}, which did not run.`,
    unconnected: 'no function is connected to the answer.',
    answer: (why: string) => `No answer: ${why}`,
  },
  // the request ended while the function worked
  stopped: 'Stopped before it returned.',
  calls: 'Model calls',
  call: (number: number, tier: string) => `${number}. ${tier}`,
  callState: {
    waiting: 'waiting',
    answered: '',
    failed: 'failed',
    unanswered: 'no reply received',
  },
  prompt: 'Prompt',
  reply: 'Reply',
  callError: 'Error the function received',
  asked: 'JSON asked for',
  anyJson: 'Any JSON',
  loadingCall: 'Loading the call…',
  tokens: (input: number, output: number) =>
    `${input.toLocaleString('en-US')} tokens in, ${output.toLocaleString('en-US')} out`,
  tokensUnknown: 'tokens unknown',
  // over a request's calls of one tier, where some reported no tokens
  usage: (tier: string, tokens: string, whole: boolean) => `${tier}: ${whole ? '' : 'at least '}${tokens}`,
  usageUnknown: (tier: string) => `${tier}: tokens unknown`,
  // how long the provider took, apart from the simulated wait
  realWait: (seconds: number) => `${seconds.toFixed(1)} real s`,
  exactText: 'Show the exact text',
  indented: 'Show it indented',
  showAll: (count: number) => `Show all ${count.toLocaleString('en-US')} characters`,
  jsonText: 'Text containing JSON',
  took: (seconds: number) => `${Number(seconds.toPrecision(2))} simulated s`,
  more: (count: number) => `${count} more not shown`,
  // the record keeps the start of a long output
  cut: (bytes: number) => `Only the start of this ${Math.round(bytes / 1024)} KB value was kept.`,
  cutInput: 'Only the start of this value was kept. The function received all of it.',
  // of the challenge's cases, sent through the system
  check: {
    start: 'Check',
    working: 'Checking the system…',
    running: (done: number, total: number, right: number) => `${done} of ${total} cases done, ${right} right`,
    passed: (right: number, total: number) => `Passed: ${right} of ${total} cases right`,
    failed: (right: number, total: number) => `Failed: ${right} of ${total} cases right`,
    // the answers were right, and the limit did not hold
    overused: 'Failed: too many cases called the large model',
    unjudged: 'No verdict',
    // over a verdict that is about an earlier system
    outdated: 'The system has changed since this check. Check it again for a new verdict.',
    missed: (cases: number) => (cases === 0 ? 'met in every case' : `missed in ${cases} ${cases === 1 ? 'case' : 'cases'}`),
    called: (cases: number, most: number) =>
      `${cases} ${cases === 1 ? 'case' : 'cases'} called it, and at most ${most} may`,
    report: 'Check',
    cases: 'Cases of the check',
    // over the answer of the request a case sent
    answer: (number: number) => `Answer, case ${number} of the check`,
    // from a part back to the case it was opened from
    back: (number: number) => `Back to case ${number}`,
    right: 'right',
    wrong: 'wrong',
    calledLarge: 'called the large model',
    // beside the answer of a later request
    answered: 'Answer in the check',
    again: 'Send this case again',
    expected: 'Expected answer',
    // the fact any short quote of the source has to hold
    quoteWith: (fact: string, from: string) => `a quote from ${from} with “${fact}”`,
    quotes: {
      too_long: (from: string) => `The quote is longer than 200 characters. Give a shorter part of ${from}.`,
      not_exact: (from: string) => `The quote is not in ${from} word for word.`,
      no_fact: (from: string) => `The quote is in ${from}, but it does not hold the answer.`,
    },
    misses: 'Missed requirements',
    tooLong: 'The answer was too long to be judged.',
    older: 'The system has changed since this case ran.',
    stopped: {
      provider: 'A model’s provider failed. You can check again.',
      credits: 'The credits for the models ran out, so check again later.',
      no_models: 'No model is connected to this server.',
      sandbox: 'The lab was busy or lost its sandbox. You can check again.',
      server: 'The server stopped during the check. You can check again.',
      cancelled: 'The check was cancelled. You can check again.',
      edited: 'The system changed during the check. You can check again.',
    },
    refreshed: 'The lab changed on another device, and the page now shows it. Check it again.',
    ends: {
      title: 'End the check?',
      says: 'This edit changes the system being checked, so the check would end without a verdict.',
      stay: 'Keep checking',
      go: 'Edit and end the check',
    },
  },
} as const;

// the board
export const PICK_HEADING = 'Next';
export const PICK_CHECK_OWED = 'Spaced check owed: recall the form from memory';
export const PICK_CHECK_OPEN = 'Spaced check open: recall the form from memory';
export const pickReviewSitting = (card: string) => `Review due: a new problem for ${card}.`;
export const pickReviewRecall = (form: string) => `Review due: recall “${form}” from memory.`;
export const pickRung = (card: string) => `The next problem in ${card}.`;
export const PICK_PROBE = 'A probe: a problem the ladder did not teach';
export const PICK_START = 'Start this card';
// a card's row on Overview and Cards: `web-app/pages/cards/cards/`
export const CONTINUE_STUDYING = 'Continue studying';
export const KEPT_CARDS = 'Kept';
export const BUILDS_ON = 'Builds on';
// the Cards page's search and topic: `web-app/pages/cards/cards/`
export const SEARCH_CARDS = 'Search cards';
export const TOPIC = 'Topic';
export const topicPicked = (name: string) => `Topic: ${name}`;
export const TOPIC_ANY = 'any';
export const CLEAR_THE_FILTER = 'Clear the filter';
export const CARDS_NONE_MATCH = 'No card matches. Change the search or the topic.';
export const cardsCount = (n: number) => (n === 1 ? '1 card' : `${n} cards`);
export const lastStudied = (when: string) => `Last studied ${when}`;
export const rungsOf = (solved: number, rungs: number) => `${solved} of ${rungs} rungs`;
export const nextStep = (what: string) => `Next: ${what}`;
export const recallForm = (form: string) => `recall ${form}`;
export const reviewDue = (form: string) => `Review due: ${form}`;
export const checkOpensOn = (when: string) => `Check opens ${when}`;
// a day near enough to count to, else its date
export const opensIn = (days: number) => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);
// Algorithms Overview before any card is started: `web-app/pages/practice/board/`
export const OVERVIEW_FIRST_NOTE = 'Study one card at a time. Each covers a technique, or one part of a bigger one.';
export const START_HERE = 'Start here';
export const OPEN_THE_CARD = 'Open the card';
export const SUGGESTED_FOR_YOU = 'Suggested for you';
export const allCards = (n: number) => `All ${n} cards →`;
// the right column of Algorithms Overview: how a card moves, then where the cards stand
export const HOW_IT_WORKS = 'How it works';
export const FOUR_STAGES = 'Every card goes through four stages.';
export const STAGE_LINES = [
  'Read the card, then solve its problems.',
  'Let a few days pass before the check.',
  'Write the code again from memory, and solve one new problem.',
  'It stuck. A short review comes back now and then.',
] as const;
export const YOUR_CARD_PROGRESS = 'Your card progress';
export const CARDS_KEPT = 'Cards kept';
export const CARD_COUNTS = { learning: 'Learning', waiting: 'Waiting', checking: 'Ready to check', notStarted: 'Not started' } as const;
export const FUNDAMENTALS_REFRESHER = 'Short questions on correctness, cost and data structures, if you want a refresher.';
const COUNTED = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const easyOpening = (n: number) =>
  n === 1 ? 'The first problem is easy.' : `The first ${COUNTED[n] ?? n} problems are easy.`;

// a technique's page
export const TECHNIQUE_LESSON = 'Lesson';
export const TECHNIQUE_CARDS = 'Cards';
export const TECHNIQUE_PROBLEMS = 'Problems';
export const TECHNIQUE_NONE = 'No served problem carries this technique.';

// the cards, and a card
export const CARDS_TITLE = 'Cards';
export const CARDS_NONE = 'No card is seeded yet.';
// the cards graph: `web-app/pages/cards/cards/graph.md`
export const CARDS_GRAPH_CAPTION =
  'An arrow points from a card to the cards that build on it. Filled cards are the ones you have started.';
export const CARDS_NO_LINKS = 'Cards with no links';
export const CARD_SUGGESTED = 'Suggested';
export const leadsToCards = (n: number) => (n === 1 ? 'leads to 1 card' : `leads to ${n} cards`);
// a graph card's accessible name: the arrows are not announced one by one
export const graphCardLabel = (name: string, stage: string | null, suggested: boolean, buildsOn: string[]) =>
  [
    name,
    stage && `stage ${stage}`,
    suggested && 'suggested',
    buildsOn.length > 0 && `builds on ${buildsOn.join(' and ')}`,
  ]
    .filter(Boolean)
    .join(', ');
export const CARD_TRIGGER = 'When to reach for it';
export const CARD_BRIEF = 'The brief';
// the brief's five sections, as `card-author` names them, and the labels the card's page reads them under
export const BRIEF_CORE_IDEA = 'Core idea';
export const BRIEF_MENTAL_MODEL = 'Mental model';
export const BRIEF_DECISION_AXES = 'Decision axes';
export const BRIEF_OUT_OF_SCOPE = 'Out of scope';
export const BRIEF_OPEN = 'Open';
export const CARD_WHEN_NOT = 'When not to';
export const CARD_FORMS = 'Forms';
export const formNumber = (n: number) => `Form ${n}`;
export const FORM_PRACTISED_BY = 'Practised by';
export const FORM_NO_RUNG = 'No rung practises this form yet.';
export const FORM_HARD = 'The hard form';
export const RUNG_NEXT = 'The next rung';
export const CARD_BEFORE_SOLVING = 'Before you solve';
// the card's panel, a goal per step: `web-app/pages/cards/card/`
export const GOAL_LEARN = 'Solve the required rungs';
export const GOAL_WAIT = 'Let the forms settle';
export const GOAL_CHECK = 'Pass the spaced checks';
export const GOAL_CHECK_AGAIN = 'Recall the missed forms again';
export const GOAL_KEPT = 'Every form is kept';
export const BAR_REQUIRED = 'required rungs solved';
export const BAR_CHECKS = 'spaced checks passed';
export const waitLine = (date: string, days: number, first: boolean) =>
  `Your ${first ? 'first' : 'next'} check opens on ${date}, in ${days === 1 ? '1 day' : `${days} days`}. A recall before then moves it later.`;
export const NEXT_FORM = 'Next form';
export const NEXT_PROBE = 'Next probe';
export const SOLVE_THE_PROBLEM = 'Solve the problem';
export const SOLVE_A_PROBE = 'Solve a probe';
export const RECALL_A_FORM_ANYWAY = 'Recall a form anyway';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const panelCounts = (
  rungs: { solved: number; total: number },
  forms: { recalled: number; total: number },
  probes: number,
  lapses: number,
) =>
  [
    `${rungs.solved} of ${plural(rungs.total, 'rung', 'rungs')} solved`,
    `${forms.recalled} of ${plural(forms.total, 'form', 'forms')} recalled`,
    plural(probes, 'probe', 'probes') + ' drawn',
    ...(lapses ? [plural(lapses, 'lapse', 'lapses')] : []),
  ].join(' · ');
export const cardKnowledgeLink = (subtopic: string) => `Complexity and more: ${subtopic} in ${SECTION_KNOWLEDGE} →`;
export const CARD_OPTIONAL = 'optional';
export const QUESTIONS_PASSED = 'questions passed';
export const checkOpens = (date: string) => `spaced check opens ${date}`;
export const checkOpen = (date: string) => `spaced check open, owed ${date}`;
export const checkOwed = (date: string) => `spaced check owed since ${date}`;
export const recallDue = (date: string) => `next recall due ${date}`;
export const recallOverdue = (date: string) => `recall due since ${date}`;
// a started card's steps, in order: `web-app/pages/cards/card/`
export const CARD_STEPS = ['Learn', 'Wait', 'Check', 'Kept'] as const;
export const STEP_CHECK_AGAIN = 'Check again';
export const stepOf = (n: number, total: number, label: string) => `Step ${n} of ${total}: ${label}`;
export const stepRungs = (solved: number, required: number) =>
  `solve the required rungs: ${solved} of ${required} solved`;
export const STEP_NO_RUNG = 'no required rung to solve yet';
export const stepRecall = (forms: number) =>
  forms === 1 ? 'recall 1 form from memory' : `recall ${forms} forms from memory`;
export const STEP_RECALL_FORMS = 'recall the forms from memory';
export const stepBy = (date: string) => ` by ${date}`;
export const stepOwed = (date: string) => `, owed since ${date}`;
export const STEP_PROBE = 'solve a probe';
export const STEP_KEPT_LINE = 'every form is kept';
export const stepMissed = (title: string, date: string) => `missed ${title} on ${date}`;
export const stepMissedForms = (forms: number, date: string) => `missed ${forms} forms since ${date}`;
export const HIDE_FORM = 'Hide the form';
export const FORM_UNCHECKED = 'Read here and never recalled, since no case checks it.';

// a problem's page and its sitting
export const PROBLEM_FALLBACK = 'The problem';
export const PROBLEM_RETIRED =
  'This problem was retired: its statement asked for something its cases do not decide. It is served to nobody, and your attempts on it stay in your log.';

// a request that the author retire the problem: `api/problems.md`
export const REPORT_PROBLEM = 'Report this problem';
export const REPORT_TITLE = 'Ask for this problem to be retired';
export const REPORT_EXPLAINED =
  'The author reads every request and retires a problem by hand. Until then the problem stays served, to you and to everyone else.';
export const REPORT_REASONS = [
  { value: 'defective', label: 'The statement asks for something its cases do not decide' },
  { value: 'copied', label: 'It copies a published problem' },
] as const;
export const REPORT_NOTE_LABEL = 'What is wrong';
export const REPORT_SEND = 'Send';
export const REPORT_SENT = 'Sent. The author reads it before retiring the problem.';
export const ELAPSED_TIME = 'Elapsed time';
export const CASES_IN_ORDER = 'Cases, in order';

// the rest
export const NOT_FOUND = 'No page here';
export const NOT_FOUND_NOTE = 'The address may be mistyped, or the page may have moved.';
export const SIGN_IN_TITLE = 'Sign in or sign up';
export const LESSON_FALLBACK = 'Lesson';
export const SETTINGS_NOTE = 'Your settings follow you to every device.';
export const GRAPH_VIEW = 'Graph view';
export const ZOOM_IN = 'Zoom in';
export const ZOOM_OUT = 'Zoom out';

export const cardsOffered = (n: number) => (n === 1 ? 'Card:' : 'Cards:');
export const NO_DIFFICULTY = 'no difficulty';

export const FINISH = 'Finish';

// the rest the pages typed inline
export const studyingSince = (when: string) => `studying since ${when}`;
export const nextRung = (title: string) => `Next rung: ${title}`;
/** The label over the next rung's title, where the press under it opens the rung. */
export const NEXT_RUNG = 'Next rung';
export const A_FORM = 'a form';
export const CUT_VALUE = 'Cut';
export const showAllKb = (bytes: number) => `Show all ${(bytes / 1024).toFixed(0)} KB`;
export const PROCEDURE = 'procedure';
export const FORM_NO_CASES = 'No case checks this form';
export const FORM_NO_CASES_SHORT = 'No case checks it';
export const NEVER_RECALLED = 'Never recalled';
export const LOADING = 'Loading…';
export const mapOf = (title: string) => `The prerequisite map of ${title}`;

export const caseLabel = (index: number, outcome: string, elapsedMs?: number | null) =>
  `case ${index + 1}: ${outcome}${elapsedMs == null ? '' : `, ${elapsedMs} ms`}`;
/** A problem's techniques in one line, as its row and its page read them. */
export const techniquesLine = (techniques: readonly string[]) => techniques.join(' / ');
// the vocabulary's names a slug does not spell
const TECHNIQUE_NAMES: Readonly<Record<string, string>> = {
  'breadth-first-search': 'Breadth-first search',
  'depth-first-search': 'Depth-first search',
  'prefix-sum': 'Prefix sums',
  'union-find': 'Union-find',
};

/** A technique's name, as the vocabulary gives it. */
export function techniqueLabel(name: string): string {
  if (Object.hasOwn(TECHNIQUE_NAMES, name)) return TECHNIQUE_NAMES[name];
  const words = name.replaceAll('-', ' ').replace(/\bdp\b/g, 'DP');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
/** A rung's status mark, named for a screen reader and a hover. */
export const rungRecordLabel = (solved: boolean) =>
  solved ? 'Solved since the run began' : 'Not solved since the run began';

/** A lesson's node on a module's map, named for whoever reads the map aloud. */
export const mapLessonLabel = (title: string) => `Lesson: ${title}`;
/** A link leaving the app carries the mark after its text: `web-app/design-system.md`. */
export const EXTERNAL_MARK = ' ↗';
export const EXTERNAL_HINT = 'Opens in the browser';
export const isExternal = (href: string) => /^https?:\/\//i.test(href);
