# The shell

The parts every signed-in page sits in: the navigation, the account menu, the
signed-in devices and the error screen that replaces a page that threw.

## Navigation

- The main bar spans the window on every signed-in web page but a
  sitting, its logo over the sidebar. The logo opens Algorithms
  Overview, and its link reads `Climbance home`. The scheme switch and
  account menu sit at the right.
- The main links are Algorithms and Fundamentals, in that order. A section
  stays selected on its detail and activity pages.
- **AI Engineering is in no main link and no phone tab until its launch.**
  The section's activities are still changing, so the app opens on
  Algorithms. A saved link still opens each AI Engineering page, with the
  section's sidebar. A development build links the section first, so the
  author reaches the section while building it. `sectionLinked` and
  `APP_HOME` in `packages/core` name the linked sections and the page the
  app opens on, for both clients.
- **The section's pages sit in the frame's sidebar.** AI Engineering's are
  Overview and Tasks. Algorithms' are Overview, Problems
  and Cards. Fundamentals lists Overview, then the released modules in the
  shared order. A reader arriving from a saved link then sees where the page
  sits. [Fundamentals home](../knowledge/home/README.md)
- **A page marks the sidebar entry it sits under**: the entry whose path is
  the longest prefix of the page's path. A card marks Cards, and a drill or
  a queue marks its section's Overview.
- **The section's pages are a column, not a row of tabs under the main
  bar.** A row of tabs, the main bar and a page's section bar stacked three
  rows of navigation on the card page. A column reads as a level apart from
  the bar above it.
- **A detail page's breadcrumb names the section and the sidebar entry**, as
  `ALGORITHMS / CARDS`, each a link. A sidebar entry's own page carries no
  breadcrumb, since the sidebar marks it.
- At phone width the logo shows its symbol alone, and the main links scroll
  sideways when space runs out. The sidebar becomes a row of underlined
  tabs under the main bar. The native app uses bottom tabs.
- **The logo's symbol reads in the brand colour, and its word in the text
  colour.** `../../brand.md` gives the logo and where the brand appears.

## Coding workspaces

- **A sitting fills the window under one toolbar, in place of the main
  bar.** The problem, cold and AI task sittings and the recall share it. The
  editor needs the height, and a cold sitting must not name the section's
  pages.
- **The toolbar links back to the source.** Regular practice puts the
  problem title above its statement. Other workspaces show their title in
  the toolbar. Every toolbar opens with the brand's symbol at 24px, before
  the link back. Session controls, the scheme
  switch and the account menu follow the link.
- **On a desk the panels fill the window, and each scrolls on its own.**
  The brief reads on the left, and the editor and its actions on the right.
  An assisted sitting adds a third column for the assistant. The page itself
  does not scroll, so the toolbar and the editor stay in view.
- **Each panel is a pane: a strip naming it, a body, and a footer holding
  its presses.** The editor runs edge to edge in its pane and draws no
  frame of its own. A border around the editor inside the pane read as a
  text box placed on a page rather than as an editor.
- **On a desk the gap between two panes drags their widths.** The browser
  keeps the widths, as it keeps the colour scheme, since they are about the
  screen rather than the user. Every workspace with the same number of panes
  shares one set of widths. The height between an editor and its results is
  kept the same way.
- **On a phone, regular practice switches between Problem and Code.** An
  assisted sitting adds Assistant. Other workspaces stack their panels.
  The toolbar wraps its controls, and long code scrolls within the editor.
- Sitting-specific controls and results are described on their pages.
  [Problem sitting](../problems/problem/README.md) ·
  [AI task](../practice/ai-task/README.md) ·
  [Recall](../cards/recall/README.md)

## Loading, errors and empty results

A pending read shows a loading state. A failed read identifies what could
not load and offers Retry. An empty result explains what the completed
read found.

## The account menu

- **The account menu opens from a round 32px avatar at the bar's right**,
  after the theme switch. The avatar shows the first letter of the account's
  address in capitals, in Ink: the primary colour, its letter in the colour
  on primary. A user no provider linked shows the first letter of the
  engine's id. The avatar is labelled `Account` for a screen reader.
- **The account menu names who the session signs in as**, and holds the
  link to the settings, the signed-in devices and the sign-out. The header
  shows a 28px avatar, the address the provider verified and `Signed in`
  under it. A long address ends in an ellipsis. A user no provider linked
  reads `Signed in with no provider linked`, since the dev login mints no
  identity to carry an address.
- **The menu's rows are the standard menu rows, 32px tall at density -2.**
  The menu is 240px wide. Settings, the author pages for an author and the
  signed-in devices come first. A rule then sets Sign out apart, in the
  neutral text colour. Signing in again undoes a sign-out, and unsent
  records get a warning before anything is lost.
- **The menu leaves the engine's own id to the settings.** The id is needed
  only when the user writes to support, and the settings show it with a copy
  press.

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
