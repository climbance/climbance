// what the practice pages, the navigation and the shared presses say, for
// every platform: a platform changes the look alone, and reads each sentence
// from here

// the sections the navigation names: `web-app/pages/shell/`
export const SECTION_AI_ENGINEERING = 'AI Engineering';
export const SECTION_ALGORITHMS = 'Algorithms';
export const SECTION_KNOWLEDGE = 'Fundamentals';
export const AI_ENGINEERING_MENU = [
  { label: 'Overview', href: '/ai-engineering' },
  { label: 'Tasks', href: '/ai-engineering/tasks' },
] as const;
// in no menu and no Browse row: a saved link alone opens the drills
export const AI_DRILLS = { label: 'Drills', href: '/ai-engineering/drills' } as const;
export const AI_DRILLS_NONE = 'No AI Engineering drills available.';
export const ALGORITHMS_PROBLEMS = { label: 'Problems', href: '/algorithms/problems' } as const;
export const ALGORITHMS_MENU = [
  { label: 'Overview', href: '/algorithms' },
  ALGORITHMS_PROBLEMS,
  { label: 'Cards', href: '/algorithms/cards' },
] as const;
// a section before its launch is in no navigation but a development build's:
// a saved link alone opens its pages
const UNLAUNCHED: readonly string[] = [SECTION_AI_ENGINEERING];
export const sectionLinked = (section: string, dev: boolean) => dev || !UNLAUNCHED.includes(section);
// where the app opens, and where the logo leads
export const APP_HOME = ALGORITHMS_MENU[0].href;
// the trail over a detail page's title, named for a screen reader
export const BREADCRUMB = 'Breadcrumb';
// the Knowledge section's first tab, before its modules
export const KNOWLEDGE_HOME_TAB = { label: 'Overview', href: '/knowledge' } as const;
export const ALGORITHMS_FOUNDATIONS = `${SECTION_ALGORITHMS} ${SECTION_KNOWLEDGE}`;
export const AI_ENGINEERING_FUNDAMENTALS = `${SECTION_AI_ENGINEERING} ${SECTION_KNOWLEDGE}`;
export const BROWSE_PROBLEMS = 'Browse problems';
export const PICK_ACTION = { problem: 'Solve the problem', recall: 'Recall the form', card: 'Continue technique' } as const;

// the way back, named by the page it returns to
export const BACK_BOARD = 'Board';
export const BACK_PROBLEMS = 'Problems';
export const BACK_CARDS = 'Cards';
export const BACK_KNOWLEDGE = SECTION_KNOWLEDGE;
export const BACK_CERTIFICATIONS = 'Certifications';
export const BACK_SIGN_IN = 'Sign in';

// what a page loads, as its loading and failed readings name it
export const OF = {
  aiDrills: 'the AI Engineering drills',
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
  devices: 'the signed-in devices',
  settings: 'the settings',
  signIn: 'the sign-in',
  module: 'the module',
  lesson: 'the lesson',
  subtopic: 'the subtopic',
  certifications: 'the certifications',
  exam: 'the exam',
  queue: 'the queue',
  author: 'the author pages',
} as const;

// the presses a sheet or a dialog closes on
export const CLOSE = 'Close';
export const COPY = 'Copy';

// the author area
export const AUTHOR_TITLE = 'Author';

// the board
export const BOARD_NOTE = 'Start or continue a card or a module, or pick a technique.';
// a technique's ability with its deviation, on the contest scale: `api/mastery.md`
export const ABILITY = 'ability';
export const abilityReading = (rating: number, deviation: number) => `${Math.round(rating)} ± ${Math.round(deviation)}`;
// above the offers listed under the pick: `api/pick.md`
export const OFFERS_HEADING = 'Then';
export const FLAWS_FOUND = 'flaws found';
export const FALSE_ALARMS = 'clean called flawed';
export const PICK_HEADING = 'Next';
export const PICK_CHECK_OWED = 'Spaced check owed: recall the form from memory';
export const PICK_CHECK_OPEN = 'Spaced check open: recall the form from memory';
export const pickReviewSitting = (card: string) => `Review due: a new problem for ${card}.`;
export const pickReviewRecall = (form: string) => `Review due: recall “${form}” from memory.`;
export const pickRung = (card: string) => `The next problem in ${card}.`;
export const PICK_PROBE = 'A probe: a problem the ladder did not teach';
export const PICK_START = 'Start this card';
export const BOARD_NEXT = 'Cards to start';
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
export const boardMoreCards = (n: number) => `${n} more on the cards list`;

// a technique's page
export const TECHNIQUE_CARDS = 'Cards';
export const TECHNIQUE_PROBLEMS = 'Problems';
export const TECHNIQUE_NONE = 'No served problem carries this technique.';

// the cards, and a card
export const CARDS_TITLE = 'Cards';
export const CARDS_NOTE =
  'One card teaches one technique: when to reach for it, and the forms to reproduce from memory. You can start with any card.';
export const CARDS_NONE = 'No card is seeded yet.';
// the cards list reads the card graph by depth: `web-app/pages/cards/cards/`
export const cardsDepth = (depth: number) => (depth === 0 ? 'Depth 0, roots' : `Depth ${depth}`);
// the cards graph: `web-app/pages/cards/cards/graph.md`
export const CARDS_GRAPH_CAPTION =
  'An arrow points from a card to the cards that build on it. White cards are the ones you have started.';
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
export const CARD_LOCKED = 'locked';
export const CARD_MET = 'met';
export const CARD_NOT_STARTED = 'not started';
export const cardWaits = (titles: string[]) => `waits on ${titles.join(', ')}`;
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
export const cardKnowledgeLink = (subtopic: string) => `Complexity and more: ${subtopic} in Knowledge →`;
export const CARD_OPTIONAL = 'optional';
export const RUNGS_SOLVED = 'rungs solved';
export const QUESTIONS_PASSED = 'questions passed';
export const FORMS_RECALLED = 'forms recalled';
export const PROBES_DRAWN = 'probes drawn';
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
export const SITTING_STATEMENT = 'Statement';
export const SITTING_CODE = 'Code';
export const ELAPSED_TIME = 'Elapsed time';
export const CASES_IN_ORDER = 'Cases, in order';

// the rest
export const NOT_FOUND = 'No page here';
export const SIGN_IN_TITLE = 'Sign in or sign up';
export const LESSON_FALLBACK = 'Lesson';
export const KNOWLEDGE_NOTE = 'Answer the questions due, then the new ones.';
export const SETTINGS_NOTE = 'Your settings follow you to every device.';
// the phone's own settings, which reach no other device
export const THIS_PHONE = 'This phone';
export const SUBTOPIC_COLUMN = 'Subtopic';
export const SCOPE_COLUMN = 'Scope';
export const GRAPH_VIEW = 'Graph view';
export const ZOOM_IN = 'Zoom in';
export const ZOOM_OUT = 'Zoom out';

// the phone's keyboard, each key named for a screen reader
export const KEY_NAMES = {
  back: 'Backspace',
  dedent: 'Dedent',
  indent: 'Indent',
  block: 'Select the block',
  lineUp: 'Move the line up',
  lineDown: 'Move the line down',
  duplicate: 'Duplicate the line',
  shift: 'Shift',
  left: 'Cursor left',
  right: 'Cursor right',
  space: 'Space',
  enter: 'Enter',
  letters: 'Letters',
  symbols: 'More symbols',
  keywords: 'Keywords',
} as const;
export const nameKey = (name: string) => `Name ${name}`;
export const KEY_SPACE = 'space';
export const MAP_FIT_PRESS = 'Fit the map';
export const cardsOffered = (n: number) => (n === 1 ? 'Card:' : 'Cards:');
export const NO_DIFFICULTY = 'no difficulty';

// the phone's own settings and sign-in: `core-package/screens.md`
export const DEVICE_NAME = 'Device name';
export const DEVICE_NAME_RULE = 'Letters, digits, - and _ only';
export const REMINDER_HOUR = 'Reminder hour (0–23)';

/** The phone's colour scheme: the system's, or one held whatever the system says. */
export type SchemeChoice = 'system' | 'light' | 'dark';
export const COLOUR_SCHEME = 'Colour scheme';
export const SCHEME_CHOICES: { value: SchemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
export const REMINDER_HOUR_RULE = '0–23';
export const REMINDER_CHANNEL = 'Review reminders';
export const SIGNED_OUT_ERROR = 'signed out: sign in again in Settings';
export const NO_ENGINE_ERROR = 'no engine address: set one in Settings';
export const NO_SESSION = 'No session';
export const FINISH = 'Finish';
export const keyboardToggle = (shown: boolean) => (shown ? 'Hide the keyboard' : 'Show the keyboard');
export const mapLessonsToggle = (shown: boolean) => (shown ? 'Hide lessons' : 'Show lessons');
export const NOT_SIGNED_IN = 'Not signed in.';

// the rest the pages typed inline
export const studyingSince = (when: string) => `studying since ${when}`;
export const nextRung = (title: string) => `Next rung: ${title}`;
/** The label over the next rung's title, where the press under it opens the rung. */
export const NEXT_RUNG = 'Next rung';
export const A_FORM = 'a form';
export const SUBMIT_KEYS = '⌘/Ctrl + Enter';
export const SUBMIT_HINT = `${SUBMIT_KEYS} · judged against the problem's own test cases`;
export const CUT_VALUE = 'Cut';
export const showAllKb = (bytes: number) => `Show all ${(bytes / 1024).toFixed(0)} KB`;
export const PROCEDURE = 'procedure';
export const FORM_NO_CASES = 'No case checks this form';
export const FORM_NO_CASES_SHORT = 'No case checks it';
export const NEVER_RECALLED = 'Never recalled';
export const LOADING = 'Loading…';
export const mapOf = (title: string) => `The prerequisite map of ${title}`;

// what a screen reader reads for a press that names its record
export const revokeLabel = (name: string) => `Sign ${name} out`;
export const startLabel = (title: string) => `Start ${title}`;
export const gradeLabel = (grade: string) => `Grade: ${grade}`;
export const raiseLabel = (step: number) => `Allow ${step} more new questions`;
export const caseLabel = (index: number, outcome: string, elapsedMs?: number | null) =>
  `case ${index + 1}: ${outcome}${elapsedMs == null ? '' : `, ${elapsedMs} ms`}`;
/** A problem's techniques in one line, as its row and its page read them. */
export const techniquesLine = (techniques: readonly string[]) => techniques.join(' / ');
/** A technique's slug in words, as a link or a line names it. */
export function techniqueLabel(name: string): string {
  const words = name.replaceAll('-', ' ').replace(/\bdp\b/g, 'DP');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
/** A rung's status mark, named for a screen reader and a hover. */
export const rungRecordLabel = (solved: boolean) =>
  solved ? 'Solved since the run began' : 'Not solved since the run began';
/** A problem table's status mark, named for a screen reader and a hover. */
export const problemRecordLabel = (row: { attempt_count: number; solved_count: number }) =>
  row.solved_count > 0
    ? `Solved, ${row.solved_count} of ${row.attempt_count} attempts`
    : row.attempt_count > 0
      ? `Attempted ${row.attempt_count === 1 ? 'once' : `${row.attempt_count} times`}, not solved`
      : 'Never attempted';
export const syncErrorLabel = (summary: string) => `Sync error: ${summary}. Tap for details.`;

// the phone's sign-in, said where a dev build and a refused flow need it
export const DEV_LOGIN_INTRO = 'The dev app syncs with the local engine.';
export const SIGN_IN_CANCELLED = 'Sign-in was cancelled.';
export const SIGN_IN_NO_CODE = 'Sign-in returned no code.';
/** A lesson's node on a module's map, named for whoever reads the map aloud. */
export const mapLessonLabel = (title: string) => `Lesson: ${title}`;
/** A link leaving the app carries the mark after its text: `web-app/design-system.md`. */
export const EXTERNAL_MARK = ' ↗';
export const EXTERNAL_HINT = 'Opens in the browser';
export const isExternal = (href: string) => /^https?:\/\//i.test(href);
