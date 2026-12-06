// what the knowledge screens say about the queue, for every platform: a
// platform changes the look alone, and reads each sentence from here
import { counted } from '../screens';
import { NEW_STEP } from '../queue';
import type { Stat } from '../practice';

// a running queue, and its summary
export const QUEUE_DONE = 'Done';
export const QUEUE_STOP = 'Stop';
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

// a topic's placement: `core-package/knowledge/placement.md`
export const PLACEMENT_NAME = 'Placement';
export const PLACEMENT_PRESS = 'Take the placement';
export const PLACED_NONE = 'Not placed';
export const PLACEMENT_NONE_LEFT = 'Every subtopic of this topic was placed already.';
export const PLACEMENT_KICKER = 'New module';
export const PLACEMENT_TAKE = 'Place me';
export const PLACEMENT_SKIP = 'Start from the beginning';
export const placementNote =
  'Know some of this topic already? Answer a short check for each subtopic. ' +
  'The answers are shown at the end, and they do not count toward your reviews.';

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
// an answered option's mark, beside its tile
export const OPTION_CORRECT = 'Correct';
export const OPTION_PICKED = 'Your pick, wrong';
export const askChoose = (n: number) => `Choose ${n}`;

/** The answer's press: an exam moves on at once, and its last question finishes it. */
export function askSubmit(exam: boolean, last: boolean): string {
  if (!exam) return ASK_SUBMIT;
  return last ? 'Submit and finish' : ASK_NEXT;
}

// the verdict's detail
export const ANSWER_DETAILS = 'Answer details';
export const DETAIL_YOUR_ANSWER = 'Your answer';
export const DETAIL_YOURS = ' ← you';
export const DETAIL_YOU = 'You:';
export const detailAccepted = (accepted: string) => ` · accepted: ${accepted}`;
export const DETAIL_NONE = 'No detail for this question yet.';

// a level exam's choices, its run and its results
export const EXAM_TITLE = 'Exam';
export const EXAM_NOTE = 'No feedback until the end.';
export const EXAM_MODULE = 'Module';
export const EXAM_CHOOSE_MODULE = 'Choose a module';
export const EXAM_SIZE = 'Questions';
export const EXAM_DONE = 'Done';
export const examReviewMissed = (n: number) => `Review missed (${n})`;
export const examReviewNext = (last: boolean) => (last ? 'Back to results' : 'Next missed');

// the lessons, and a lesson
export const LESSONS_TITLE = 'Lessons';
export const aboutMinutes = (n: number) => `~${n} min`;

/** A lesson row's counts: its status, then its minutes where the text is held. */
export function lessonStats(status: string, minutes: number): Stat[] {
  const stats: Stat[] = [{ value: status, label: '' }];
  if (minutes) stats.push({ value: aboutMinutes(minutes), label: '' });
  return stats;
}

/** Under a lesson's title: its module, its minutes where the text is held, and whether it is read. */
export function lessonNote(module: string, minutes: number | null, read: boolean): string {
  return [module, minutes ? aboutMinutes(minutes) : null, read ? 'read' : null].filter(Boolean).join(' · ');
}

export const LESSON_MISSING = 'This lesson is not in the current modules.';
export const LESSON_NO_TEXT = "This lesson's text is not in the snapshot yet.";
export const LESSON_NEXT = 'Next';
export const LESSON_RELATED = 'Related';
export const LESSON_MARK_READ = 'Mark read';
export const LESSON_MARK_UNREAD = 'Mark unread';

// a paused module leaves exams unless the user names it, so its choice says so
export const examModuleChoice = (c: { title: string; paused?: boolean }) =>
  c.paused ? `${c.title} (paused)` : c.title;

// a certification exam's choices: its rule, before the sample is drawn
export function certExamRule(size: number, passShare: number): string {
  return `${counted(size, 'question')}, pass ${Math.round(passShare * 100)}%. Stopping before the last question stores the exam as not passed.`;
}
export const CERT_EXAM_START = 'Start the exam';
export const CERT_EXAM_MISSING = 'No certification of that name is open.';

// an estimate drill's stated texts: `content-repo/ai-drills.md`
export const ESTIMATE_SENT = 'Sent';
export const ESTIMATE_RECEIVED = 'Received';
export const ESTIMATE_ANSWER = 'Your estimate';
