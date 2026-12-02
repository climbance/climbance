# The shell

The parts every signed-in page sits in: the navigation, the account menu, the
signed-in devices and the error screen that replaces a page that threw.

[`frame.md`](frame.md) draws the navigation and the header at low fidelity, and
[`readings.md`](readings.md) draws a page loading, failed and empty.

## The navigation

- **The main navigation names AI Engineering, Algorithms and Knowledge in
  that order.** Algorithms opens Overview and links to Techniques,
  Problems and Cards. AI Engineering opens its Overview and links to
  Tasks and Drills. The Knowledge submenu lists the released modules.
- **The scheme switch and the account menu sit at the right of the
  navigation**, apart from the sections, since neither names a page.
- **At phone width the wordmark reads as its flame dot alone.** The
  navigation scrolls sideways when its links run out of room.
- **The web marks Algorithms on its submenu and on practice pages.**
  A picked problem's back link still names the page where the pick began.

## Browsing and coding

- **The main navigation keeps the same alignment on every web page.** A
  section's browsing pages add its submenu above the page title.
- **Problem and AI task sittings use a wide workspace.** The compact
  header keeps the back link and short title together. The brief goes on
  the left and the editor and actions go on the right. The columns stack
  at narrow widths.

## The account menu

- **The account menu names who the session signs in as**, and holds the
  link to the settings, the signed-in devices and the sign-out. The address the
  provider verified names the user, with the engine's own id under it. A user
  no provider linked is named by that id instead, since the dev login mints
  no identity to carry an address.
- **The account menu links the guide**, on both clients, so a user can
  reread it once the board's panel is gone. `../practice/guide/README.md`
  gives the guide.

## The signed-in devices

- **Signed-in devices open from the account menu**, as a dialog on the web
  and a screen on the phone. The list names every browser and app signed in
  as the account, by its name and when it was last used, with a press to
  revoke it. A lost phone or a browser left signed in
  elsewhere is cut off there, where its own sign-out cannot reach.
- **The list names the device it is read on**, on both clients, and that row
  signs out rather than revoking. Signing out sends the outbox first, and a
  bare revoke would leave the outbox unsent.
- **A browser is named by its agent's browser and system**, such as Chrome
  on macOS. An app is named by the device name it signed in with.

## The error screen

- **A screen that throws is replaced by an error screen**, on both clients.
  The screen says the error was reported, and offers Reload and Send
  feedback. Without it a throw in one screen leaves a blank page, and the user
  cannot tell a fault from a page still loading.
