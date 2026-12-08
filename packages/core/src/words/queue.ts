// what the knowledge screens say about the queue: the web app adds the look
// alone, and reads each sentence from here
import { NEW_STEP } from '../queue';
import { counted } from '../screens';

// a running queue, and its summary
export const QUEUE_DONE = 'Done';
export const QUEUE_STOP = 'Stop studying';
export const studyBar = (scope: string) => `Study · ${scope}`;
export const STUDY_ALL = 'Fundamentals';
export const STUDY_REVIEWS = 'Reviews';
export const QUEUE_RAISE = `Allow ${NEW_STEP} more new questions`;
export const STUDY_RAISE = `Allow ${NEW_STEP} more new questions today`;
export const STUDY_LIMIT_REACHED = "You've reached today's limit for new questions.";
export const STUDY_EMPTY = 'No questions are ready to study here.';
export const BACK_TO_MODULE = 'Back to module';
export const QUEUE_ANSWERED = 'answered';
export const queueLeft = (line: string) => `Left: ${line}`;

// the lesson a queue stops on
export const LESSON_STOP_KICKER = 'New lesson';
export const LESSON_STOP_READ = 'Read';
export const LESSON_STOP_LATER = 'Later';

// the baseline test a queue stops on: `core-package/knowledge/baseline-tests.md`
export const BASELINE_KICKER = 'Before you start';
export const BASELINE_NAME = 'Baseline test';
export const BASELINE_TAKE = 'Take the test';
export const BASELINE_SKIP = 'Skip';
export const baselineNote = (n: number) =>
  `${n} ${n === 1 ? 'question' : 'questions'} on what you know already, with the answers shown at the end. ` +
  'They do not count toward your reviews. In four weeks the same questions show what you gained.';

// the delayed test a queue stops on at its start
export const DELAYED_KICKER = 'Four weeks on';
export const DELAYED_NAME = 'Delayed test';
export const DELAYED_LATER = 'Later';
export const delayedNote = (n: number, since: string) =>
  `The ${n} ${n === 1 ? 'question' : 'questions'} of your baseline test on ${since}, asked again. ` +
  'The difference in score is what you gained. They do not count toward your reviews.';

// one question
export const ASK_NEXT = 'Next';
export const ASK_SUBMIT = 'Submit';
export const ASK_REVEAL = 'Reveal';
export const ASK_ANSWER = 'Answer';
export const ASK_TICK_RECALLED = 'Tick the points you recalled';
export const ASK_TRAPS = 'Common wrong answers';
export const ASK_SAID_TRAP = 'I said this';
export const ASK_SAID_ELSE = 'I also said something else wrong';
export const askChoose = (n: number) => `Choose ${n}`;
export const askKeys = (n: number) => `Keys 1–${n} to select · Enter for the next question`;

// an answer's feedback: `web-app/pages/knowledge/queue/`
export const FEEDBACK_CORRECT = 'Correct';
export const FEEDBACK_YOURS = 'Your answer';
export const FEEDBACK_ACCEPTED = 'Accepted';
export const FEEDBACK_GUESS = 'Guessed: not counted as passed, so it comes back.';
export const mistakeBehind = (belief: string) => `The mistake behind it: ${belief}`;
export const OTHER_MISCONCEPTIONS = 'Other misconceptions';
export const COMMON_MISCONCEPTIONS = 'Common misconceptions';
export const READ_THE_LESSON = 'Read the lesson';
export const lessonIn = (sub: string, minutes: number, read: boolean) =>
  [`Lesson in ${sub}`, minutes ? aboutMinutes(minutes) : null, read ? 'read' : null].filter(Boolean).join(' · ');

// a test: its start, its run, its results and its missed review. `web-app/pages/knowledge/test/`
export const TEST = 'Test';
export const testTitle = (module: string) => `Take a test on ${module}`;
export const TEST_ABOUT =
  'A fixed set of questions, with no feedback until the end. The ones you get wrong or skip come back in your reviews. ' +
  "A question you haven't seen before counts toward today's new questions.";
export const TEST_SIZE = 'Questions';
export const testAll = (n: number) => `All ${n}`;
export const testOpen = (n: number) => `${counted(n, 'question')} ${n === 1 ? 'is' : 'are'} open in this module.`;
export const TEST_BACK = 'Back to the module';
export const TEST_START = 'Start the test';
export const testBarTitle = (name: string, scope: string) => `${name} · ${scope}`;
export const testAt = (i: number, n: number) => `Question ${i} of ${n}`;
export const TEST_END = 'End the test';
export const TEST_END_TITLE = 'End the test now?';
export const testEndNote = (n: number) =>
  `${counted(n, 'question')} ${n === 1 ? 'is' : 'are'} unanswered. ` +
  `${n === 1 ? "It counts against the score and doesn't" : "They count against the score and don't"} come back in your reviews.`;
export const TEST_KEEP = 'Keep answering';
export const TEST_SKIP = 'Skip';
export const testScore = (score: number, n: number) => `${score} of ${n} correct`;
export const testTaken = (name: string, n: number) => `${name} of ${counted(n, 'question')}, taken today.`;
export const testReview = (n: number) => `Review ${n} missed`;
export const testBackTo = (module: string) => `Back to ${module}`;
export const TEST_BACK_STUDYING = 'Back to studying';
export const TEST_BY_TOPIC = 'By topic';
export const TEST_THIS = 'This test';
export const TEST_CORRECT = 'Correct';
export const TEST_WRONG = 'Wrong';
export const TEST_SKIPPED = 'Skipped';
export const TEST_UNANSWERED = 'Unanswered';
export const testTopicScore = (score: number, n: number) => `${score} of ${n}`;
export const TEST_ANOTHER = 'Take another test';
export const BACK_TO_RESULTS = 'Back to results';
export const missedAt = (i: number, n: number) => `Missed ${i} of ${n}`;
export const MISSED_PREVIOUS = 'Previous';
export const missedNext = (i: number, n: number) => `Next missed (${i} of ${n})`;

/**
 * What comes back in the reviews, by the results' own counts: a wrong or
 * skipped answer is stored, and an unanswered question is not.
 * `core-package/knowledge/exams.md`
 */
export function testComeBack(wrong: number, skipped: number, unanswered: number): string {
  const stored = wrong + skipped;
  const parts = [wrong ? `${wrong} wrong` : '', skipped ? `${skipped} skipped` : ''].filter(Boolean).join(' and ');
  const back = stored ? `The ${parts} ${stored === 1 ? 'question comes' : 'questions come'} back in your reviews.` : '';
  if (!unanswered) return back;
  const left = `The ${unanswered} unanswered ${unanswered === 1 ? "question doesn't" : "questions don't"}`;
  return stored ? `${back} ${left}.` : `${left} come back in your reviews.`;
}

// the lessons, and a lesson
export const LESSONS_TITLE = 'Lessons';
export const aboutMinutes = (n: number) => `~${n} min`;

/** Under a lesson's title: its module, its minutes where the text is held, and whether it is read. */
export function lessonNote(module: string, minutes: number | null, read: boolean): string {
  return [module, minutes ? aboutMinutes(minutes) : null, read ? 'read' : null].filter(Boolean).join(' · ');
}

export const LESSON_NO_TEXT = "This lesson's text is not in the snapshot yet.";
export const LESSON_NEXT = 'Next';
export const LESSON_RELATED = 'Related';
export const LESSON_MARK_READ = 'Mark read';
export const LESSON_MARK_UNREAD = 'Mark unread';
