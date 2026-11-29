import { readDocument, type ServedDocument } from './privacy';

// how to delete a Climbance account, served at `/delete-account`: the address
// the Play listing names, so it opens with no session
const DELETION = `# Deleting your account

Last updated: 29 November 2026

This page says how to delete your Climbance account and its data, and what
is kept afterwards. Climbance is run by Maksim Lunochkin.

## Delete it in the app

1. Sign in to Climbance, on the phone app or at
   [app.climbance.com](https://app.climbance.com).
2. Open **Settings** from the account menu.
3. Under **Your record**, press **Delete the account**.
4. Type the email address the dialog names, and press **Delete the account**
   again.

The account is deleted at once. **Export the record**, beside the same button,
saves a copy of your record as a JSON file first, if you want one.

## Ask by email

If you cannot sign in, write to
[maksim@lunochkin.com](mailto:maksim@lunochkin.com) from the email address
you signed in with, and ask for your account to be deleted. The account is
deleted within 30 days, and you get a reply when it is done.

You can also ask by email to erase your practice record and keep the account.
Your email, your sign-in and your signed-in devices are then kept, and a new,
empty record starts.

## What is deleted

Deleting the account removes all of these from the database at once:

- your email address, your Google or GitHub account id, and when you first
  signed in;
- your sessions and your signed-in phones and browsers;
- your whole practice record: sittings, submitted code, answers, cards,
  recalls, retirement requests, feedback notes and failed runs;
- any invitation of your email address.

## What is kept, and for how long

- The database's backups hold a copy for up to 30 days more. The copy is
  deleted when those backups expire.
- The server's log of requests and errors holds your user id for up to 14
  days, and then the log is deleted.
- A copy of your record on a phone or in a browser is deleted when that
  device signs out.

Nothing else is kept. Signing in again afterwards starts a new account with
an empty record.

The privacy policy, at app.climbance.com/privacy, says everything Climbance
stores and why.
`;

export const accountDeletion = (text: string = DELETION): ServedDocument =>
  readDocument(text, 'Deleting your account');
