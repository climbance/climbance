// what the knowledge screens say about the home, for every platform: a
// platform changes the look alone, and reads each sentence from here
import type { Stat } from '../practice';
import { SETTING_RANGE, type SettingName } from '../settings';

// the platform a device names itself by, where a sentence says "this browser"
export type ThisDevice = 'browser' | 'phone';

// the home
export const MODULES_OF = 'the modules';
export const NO_MODULES = 'No module is seeded yet.';
export const CERTIFICATIONS_LINK = 'Certifications';
export const CONTINUE = 'Continue';
// a log with no answer and no lesson mark has nothing to continue: `web-app/pages/knowledge/home/`
export const START = 'Start';
export const continueLabel = (acted: boolean) => (acted ? 'Continue studying' : 'Start studying');
export const EXAM_LINK = 'Exam';
export const PAUSED = 'paused';
export const MODULES_HEADING = 'Modules';

// the overview's hero: what Continue serves first, as `studyHero` reads it:
// `web-app/pages/knowledge/home/`
const questions = (n: number) => `${n} ${n === 1 ? 'question' : 'questions'}`;
const newQuestions = (n: number) => `${n} new ${n === 1 ? 'question' : 'questions'}`;
export const STUDY_NEXT = 'Study next';
export const DONE_FOR_TODAY = 'Done for today';
export const START_THE_REVIEW = 'Start the review';
export const addNew = (n: number) => `Add ${n} new questions`;
export const reviewTitle = (n: number) => `Review ${questions(n)}`;
export const REVIEW_NOTE = 'Questions you answered before that are due again.';
export const AHEAD_NOTE = 'Questions you answered a few minutes ago, due again within 20 minutes.';
export const thenNew = (n: number, sub: string, module: string) =>
  `Then up to ${newQuestions(n)}, starting with ${sub} in ${module}.`;
export const lessonFirst = (minutes: number, n: number) =>
  `Starts with ${minutes ? `a ${minutes}-minute lesson` : 'a lesson'}, then ${newQuestions(n)}.`;
export const newLeftIn = (n: number, module: string) => `${newQuestions(n)} left today, in ${module}.`;
export const moduleTopic = (module: string, topic: string) => `${module}: ${topic}`;
export const startingWith = (perDay: number, sub: string) =>
  `Up to ${newQuestions(perDay)} a day, starting with ${sub}.`;
export const baselineFirst = (q: number, n: number) =>
  `Starts with a ${q}-question test of what you already know, with the answers shown at the end.` +
  (n ? ` Then up to ${newQuestions(n)}.` : '');
export const placementFirst = (n: number) =>
  `Starts with a short check of what you already know in this topic, then up to ${newQuestions(n)}.`;
export const delayedTitle = (topic: string) => `Delayed test: ${topic}`;
export const delayedFirst = (q: number, since: string) =>
  `The ${questions(q)} of your baseline test on ${since}, asked again to show what you gained.`;
export const NOTHING_DUE = 'Nothing due';
export const nextReview = (when: string) => `Next review ${when}`;
export function doneToday(reviews: number, fresh: number): string | null {
  const parts = [
    reviews ? `${reviews} ${reviews === 1 ? 'review' : 'reviews'}` : '',
    fresh ? newQuestions(fresh) : '',
  ].filter(Boolean);
  return parts.length ? `Today's ${parts.join(' and ')} ${reviews + fresh === 1 ? 'is' : 'are'} done.` : null;
}


/** A module row's counts: what it owes now, then how much it holds. */
export const moduleStats = (due: number, total: number): Stat[] => [
  { value: due, label: 'due' },
  { value: total, label: total === 1 ? 'question' : 'questions' },
];

// the account menu
// the menu's avatar: the address's first letter, or the id's where no provider linked one
export const initial = (me: { email: string | null; user_id: string } | undefined) =>
  me === undefined ? '' : (me.email ?? me.user_id).charAt(0).toUpperCase();
export const SETTINGS = 'Settings';
export const SIGNED_IN_DEVICES = 'Signed-in devices';
export const SIGN_OUT = 'Sign out';
// shown to a user with author access: `web-app/pages/author/README.md`
export const AUTHOR_LINK = 'Author pages';
// the address the provider verified, and the engine's own id where no provider linked one
export const named = (me: { email: string | null; user_id: string } | undefined) =>
  me === undefined ? 'Signed in' : (me.email ?? me.user_id);
export const READING_SESSION = 'Reading the session…';
export const NO_PROVIDER_LINKED = 'Signed in with no provider linked';
// the account menu's header names the address alone, and the settings add the engine's id
export const SIGNED_IN = 'Signed in';
export function addressOf(me: { email: string | null } | undefined): string {
  if (me === undefined) return READING_SESSION;
  return me.email ?? NO_PROVIDER_LINKED;
}

// the settings
export const ACCOUNT = 'Account';
const PROVIDER_NAMES = { google: 'Google', github: 'GitHub' } as const;
type Connected = { provider: keyof typeof PROVIDER_NAMES; email: string };
// the account card's first row: the address, and the providers it signs in through
export const NO_EMAIL = 'No email address';
export const accountLabel = (me: { email: string | null } | undefined) =>
  me === undefined ? READING_SESSION : (me.email ?? NO_EMAIL);
export const NO_PROVIDER_YET = 'No sign-in provider linked yet';
// an account's address shows only where it differs from the name above it
export function providerLine(accounts: Connected[], name: string | null): string {
  if (!accounts.length) return NO_PROVIDER_YET;
  const each = accounts.map((a) =>
    a.email === name ? PROVIDER_NAMES[a.provider] : `${PROVIDER_NAMES[a.provider]} (${a.email})`,
  );
  const listed = each.length === 1 ? each[0] : `${each.slice(0, -1).join(', ')} and ${each.at(-1)}`;
  return `Signed in with ${listed}`;
}
// the engine's id, which support finds a user's records by
export const USER_ID = 'User ID';
export const USER_ID_NOTE = 'Quote it when you contact support';
export const COPIED = 'Copied';
// the id's two ends, which a reader compares, with the middle cut
export const middleCut = (id: string) => (id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-8)}` : id);
export const devicesCounted = (n: number) => (n === 1 ? '1 device' : `${n} devices`);
export const STUDY = 'Study';
export const STUDY_SUBTOPIC = 'Study this subtopic';
export const studySubtopicLabel = (title: string) => `${STUDY_SUBTOPIC}, ${title}`;
export const SETTING_LABEL: Record<SettingName, string> = {
  new_per_day: 'New questions per day',
  exam_size: 'Quiz size',
};
export function settingRange(name: SettingName): string {
  const [low, high] = SETTING_RANGE[name];
  return `${low} to ${high}`;
}
const SETTING_NOTE: Record<SettingName, string> = {
  new_per_day: 'Questions you see for the first time each day. Reviews have no limit.',
  exam_size: 'Questions in one quiz.',
};
// a study setting's line under its label, ending on the range it takes
export const settingNote = (name: SettingName) => `${SETTING_NOTE[name]} ${settingRange(name)}.`;
// shown beside a field for a moment after it saved itself
export const SAVED = 'Saved';
export const SAVED_MS = 2000;
export const SYNC_NOW = 'Sync now';
export const waitingToSend = (n: number) => `${n} ${n === 1 ? 'record waits' : 'records wait'} to be sent`;

// the sign-out
export const SIGN_OUT_TITLE = 'Sign out and lose unsent records?';
export function signOutWarning(n: number, here: ThisDevice): string {
  const one = n === 1;
  return `${one ? 'One record' : `${n} records`} did not reach the engine. Signing out now deletes ${one ? 'it' : 'them'} from this ${here}.`;
}
export const STAY_SIGNED_IN = 'Stay signed in';

// the export and the deletion
export const FEEDBACK = 'Feedback';
export const HELP = 'Help';
export const FEEDBACK_NOTE = 'Something off, or missing? Tell us.';
export const SEND_FEEDBACK = 'Send feedback';
export const FEEDBACK_TITLE = 'Send feedback to the author';
export const FEEDBACK_EXPLAINED =
  'What works, what broke, what you miss. The note is kept with your record, with the page you sent it from.';
export const FEEDBACK_LABEL = 'Your note';
export const FEEDBACK_SEND = 'Send';
// the way out of a note's dialog, the report's and the feedback's
export const CLOSE_UNSENT = 'Close without sending';
export const FEEDBACK_SENT = 'Sent. Thank you.';
export const BROKE_TITLE = 'Something broke';
export const BROKE_EXPLAINED = 'The error was reported to the author. Reloading usually brings the page back.';
// the web reloads the page, and the phone draws the screen again
export const RELOAD = 'Reload the page';
export const RELOAD_SCREEN = 'Reload the screen';
export const YOUR_DATA = 'Your data';
// the row and its press share the word: the row's line names the object
export const EXPORT = 'Export';
export const EXPORT_NOTE = 'Every record of your practice, as one JSON file.';
export const EXPORTING = 'Gathering every record of your practice…';
export const RECORD_FILE = 'climbance-record.json';
export const recordSaved = (where: string) => `Saved to ${where}.`;
export const DELETE_ACCOUNT = 'Delete the account';
// the row's press only opens the confirmation, which names the act in full
export const DELETE_OPEN = 'Delete…';
export const DELETE_NOTE =
  "Deletes your account and every record of your practice. Export first if you want to keep them. This can't be undone.";
export const DELETE_ACCOUNT_TITLE = 'Delete the account and its record?';
export const deleteAccountWarning = (name: string) =>
  `Your whole record and your sign-in are deleted, and this cannot be undone. Signing in again starts a new account. Type ${name} to confirm.`;
export const KEEP_ACCOUNT = 'Keep the account';

// the signed-in devices
export const REVOKED_NOTE = 'A revoked device is signed out at its next request.';
export const thisDevice = (here: ThisDevice) => `this ${here}`;
export const REVOKE = 'Sign this device out';

// the login
// the brand's line, which the login shows beside the logo: `web-app/brand.md`
export const BRAND_LINE = 'Practice that compounds.';
export const LOGIN_INTRO = 'Your first sign-in creates your account.';
export const continueWith = (provider: keyof typeof PROVIDER_NAMES) => `Continue with ${PROVIDER_NAMES[provider]}`;
export const devLoginAs = (user: string) => `Dev login as ${user}`;
export const SIGN_IN_LOADING = 'Reading the sign-in…';
export const NO_SIGN_IN = 'No sign-in is configured.';
export const NO_DEV_LOGIN = 'The engine offers no dev login, which the dev app signs in through.';
export function signInUnread(error: string): string {
  if (/network request failed|failed to fetch|timed? ?out|offline/i.test(error)) {
    return 'No connection. The sign-in is read from the engine.';
  }
  return `The sign-in did not load: ${error}`;
}

// the codes `Refusal` in `api/signin.py` sends back. The code carries no
// address, so a refusal names none
const REFUSALS: Record<string, string> = {
  incomplete: 'That sign-in did not complete. Try again.',
  'no-email': 'That account has no verified email address. Verify one there, or use your other account.',
  full: "Today's places are taken. Try again on a later day.",
};
export const refusal = (code: string) => REFUSALS[code] ?? REFUSALS.incomplete;

// the privacy policy and the terms of use, linked from both clients' login
export const PRIVACY_NOTE = 'The app stores what you attempt and what a model says about it.';
export const PRIVACY_LINK = 'Privacy policy';
export const TERMS_LINK = 'Terms of use';

// the overview's module rows and its right column: `web-app/pages/knowledge/home/`
export const nextSub = (sub: string) => `Next: ${sub}`;
export const passedOf = (passed: number, total: number) => ({ value: `${passed} of ${total}`, label: 'passed' });
export const dueStat = (n: number) => ({ value: n, label: 'due' });
export const questionsStat = (n: number) => ({ value: n, label: n === 1 ? 'question' : 'questions' });
/** A module nobody started reads as its first three topics: "Basics, Strings, Lists and 4 more". */
export const topicsLine = (names: readonly string[]) =>
  names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');
export const HOW_INTRO = 'Short questions, a few new ones each day.';
// each line checked against the queue: `core-package/knowledge/queues.md`
export const HOW_LINES: readonly { label: string; line: string }[] = [
  { label: 'Answer', line: 'One short question at a time.' },
  { label: 'Read', line: 'Some subtopics have a short lesson, offered before their new questions.' },
  { label: 'Review', line: 'A question you pass comes back within minutes, then after days, then less often.' },
];
export const YOUR_PROGRESS = 'Your progress';
export const PASSED_HEAD = 'Questions passed';
export const DUE_TODAY = 'Due today';
export const NEW_LEFT_TODAY = 'New left today';
export const ANSWERED_TODAY = 'Answered today';
export const NEXT_REVIEW = 'Next review';
export const NO_REVIEW = 'None';
