// the privacy policy, served at `/privacy`, which the providers' consent
// screens name
const POLICY = `# Privacy policy

Last updated: 9 December 2026

Climbance is an app for practising algorithmic problem solving, used in a
browser. Anyone may sign up. This page says what Climbance stores about you, why it stores it, and who can read it.

Climbance is run by Maksim Lunochkin. Write to
[maksim@lunochkin.com](mailto:maksim@lunochkin.com) with any request about this
policy.

## Signing in

You sign in through Google or GitHub, and Climbance never sees a password.

- The app asks the provider for your account's id and your verified email
  address, and nothing else.
- The app stores that id, that email, and when you first signed in. It stores
  no name and no profile picture.
- Climbance opens a limited number of new accounts each day, and a limited
  number in all. A first sign-in past either limit is refused before anything
  about it is stored, and you can try again on a later day.

## Your session

- While you sign in, a cookie carries the sign-in's own checks between the
  app and the provider. It expires after 10 minutes.
- Signing in then sets a cookie holding a random token. The page's scripts
  cannot read either cookie.
- The database holds a hash of the token rather than the token, with when the
  session began and when it expires.
- The database also holds when the session was last used.
- A session lasts 30 days. Signing out ends the session on the server and
  clears the cookie.
- The app runs no analytics and no advertising, and loads nothing from another
  site.

## Your practice

The app stores what you do in it, so that it can show your progress:

- each sitting: the problem, when the sitting started and ended, and every
  pause;
- each submission: your code, how long it took, and how it did on each of the
  problem's test cases;
- your answers after a submission: which techniques you used, and why the
  submission went the way it did;
- each card you start studying, when you started, and the problems drawn for
  it;
- each form you write from memory: your code, how it did on the form's test
  cases, and which hints you took;
- each request that a problem be retired: the problem, the reason and your
  note;
- each note of feedback you send: the note, the app it was sent from and the
  page;
- each submission or recall the server failed to run: when, which kind, and
  the server's message;
- each answer to a knowledge question, each round of questions, and your
  study choices: each module's status and order, the lessons you
  marked read, your daily limit and its raises, and the exam size. Each of these names the device it was made on.

This record is private to you, and no other user can see it. Maksim Lunochkin
can read it through the database.

## On your device

- The browser keeps a copy of the knowledge questions and of
  your record, so questions work without a connection. A record not yet sent
  waits in that copy and is sent at the next connection.
- Signing out sends what waits, then deletes the copy. Where something cannot
  be sent, the app names it and asks before deleting it.
- The browser saves your editor draft so you can return to it, and remembers
  your colour scheme. Running or submitting code sends it to Climbance for
  execution.

## Language models

When you send a message in an assisted sitting, Climbance sends your message,
the current editor files (including unsubmitted code), the problem statement
and function signature, and earlier messages and replies from that sitting
through OpenRouter to the company serving the model. Climbance stores the full
request and the reply or error with your practice record.

Climbance may also send your submitted code through OpenRouter to identify
the techniques you used. That request and its answer are stored with your
record.

OpenRouter is based in the United States, and so are most of the companies
serving the models. Your code can therefore be processed outside the European
Union. OpenRouter covers such transfers by the European Commission's adequacy
decisions and its standard contractual clauses (GDPR Art. 45 and 46).

## Why the app uses your data

- Your email, your sign-in and your practice record are used to provide the
  app you signed in to: letting you in, and showing your progress. The legal
  basis is the performance of that service for you (GDPR Art. 6(1)(b)).
- Sending submitted code for classification serves the operator's legitimate
  interest in naming the techniques you used, so that your progress is shown
  per technique (GDPR Art. 6(1)(f)). You can object by writing to the address
  above. Climbance then stops sending your code for classification.

## Where it is stored

Everything above that is not kept on your device is stored in one database, on
a server rented from a hosting provider in the European Union. Backups of the database are kept away from that
server for 30 days.

## How long it is kept

- Your record, your email and your sign-in are kept until you delete your
  account, since the record is what shows your progress.
- An account that has not been used for 12 months, in any browser, is
  deleted as if you had deleted it yourself.
- Deleting the account removes them from the database at once. The backups
  hold a copy for up to 30 days more, and the copy is deleted with them.
- A session ends after 30 days. An
  ended one stays in the database, unable to sign anyone in, until the account
  is deleted.
- The server keeps a log of the requests it answered and the errors it met.
  When the app meets an error it did not expect, it sends the error and the
  page to that log, with your user id and none of your code. The log is
  deleted after 14 days.

## Your rights

The settings, in the browser, export your whole record as a JSON file, and
delete your account. Deleting the account erases your record, your sign-in,
and your sessions at once. Signing in again starts a new account with an
empty record.

You can also write to the address above to ask for any of these:

- a copy of your whole record, as JSON;
- correction of what the app stores about you;
- erasure of your whole record, which cannot be undone;
- a restriction of how your data is used, or an objection to a use.

Erasure, and deleting the account, remove your record from the database at
once, and from the backups once they expire, within 30 days. An erasure you
write to ask for keeps your email, your sign-in and your sessions, so you can
still sign in, and a new record starts. A copy in a browser is deleted when
that browser signs out.

You can also complain to the data protection authority of the country where you
live.

## Changes

This page changes when what the app stores changes, and the date at the top
says when it last changed.
`;

// a served legal text: the privacy policy, and the terms of use beside it
export interface ServedDocument {
  title: string;
  updated: string | null;
  // the prose, with the title and the date taken off: both read in the header
  body: string;
}

export function readDocument(text: string, fallbackTitle: string): ServedDocument {
  return {
    title: /^#\s+(.+)$/m.exec(text)?.[1] ?? fallbackTitle,
    updated: /^Last updated:\s*(.+)$/m.exec(text)?.[1] ?? null,
    body: text
      .replace(/^#\s+.+$/m, '')
      .replace(/^Last updated:.*$/m, '')
      .trimStart(),
  };
}

export const privacyPolicy = (text: string = POLICY): ServedDocument => readDocument(text, 'Privacy policy');

export const lastUpdated = (updated: string) => `Last updated ${updated}`;
