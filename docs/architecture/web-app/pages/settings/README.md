# The settings

The page at `/settings` and the phone's Settings screen, under no section.
The account menu opens it, as `../shell/README.md` gives.

- **The settings are a page of their own, `/settings`, as on the phone.** The
  page reads as the phone's Settings screen does: the account first, then
  the Study settings, the daily limit on new questions and the quiz size.
  A reader of either client then finds a standing choice in the same place.
  The Your data card follows, holding the record's export, and then the Help
  card, holding the feedback press. The phone's Help card also links the
  privacy policy and the terms of use. The account's deletion is a card of
  its own, last on both clients, since the deletion is the one act there
  that cannot be undone.
- **The page is one centred column, at most 720px wide.** The title takes
  the title role, below the display a reading page takes, and its lead line
  is meta in the muted colour. Each section's heading is the small section
  heading. A page of standing choices is scanned for one row, and a display
  title would push the rows below the fold.
- **Every section is a card of rows**, `SettingsRows` on the web and
  `settingRows` on the phone. A row holds its label and an optional muted
  line at the left, and its control at the right. A thin rule separates two
  rows, and on a phone the control wraps under the label. No press or line
  sits outside a card, so each choice reads at the same place in its row.
- **The phone adds a This phone card**, holding the device name and the
  colour scheme. These two settings are about one phone and reach no other
  device.
- **A study setting is a record of the user's log**, so a change on one client
  stands on the other. `../../../api/knowledge-log.md` gives the records. The
  device name and the reminder hour are about one phone, and stay on the
  phone's screen alone.
- **Each field saves itself as the user leaves it**, or presses Enter. A
  field saves only a valid value that differs from the stored one, and then
  shows `Saved ✓` beside it for two seconds. An out-of-range value stays
  unsaved and shows its range as an error under the field. The page has no
  Save press, since a choice the user made and left should not wait for a
  second press to count.
- **A value another device set reaches every field at the next sync**, except
  the field the user is typing in.

## The cards

- **The Account card names the address and the providers it signs in
  through**, as `Signed in with Google`. An account with no provider reads
  `No sign-in provider linked yet`.
- **The User ID row shows the engine's id cut in the middle**, with both ends
  kept, beside an outline Copy press. Support finds a user's records by the
  id, and a reader compares an id by its ends. The press reads `Copied` for
  two seconds after the copy succeeds.
- **Signed-in devices is a row with the device count and a chevron**, and
  Sign out is a quiet row with its icon. The card then holds one press, the
  Copy press, and every other act is a whole row.
- **The web syncs study progress automatically.** The phone's Your data card
  leads with the sync's status and a Sync now press, since the phone keeps a
  copy of the log that a sync sends.
- **The export row and its press both read `Export`.** The row's line names
  the object, every record of the practice as one JSON file, so the press
  needs only its verb.
- **The deletion card has a faint destructive border**, its label in the
  destructive colour and a line saying what goes. Its destructive `Delete…`
  press only opens the confirmation. The confirmation's own press reads
  `Delete the account`, and stays disabled until the user types the
  account's address back. One mistaken press then deletes nothing.

Connected accounts are listed oldest first. An address is displayed
separately when it differs from the address that names the signed-in user.
