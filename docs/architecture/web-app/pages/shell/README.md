# The shell

The parts every signed-in page sits in: the navigation, the account menu and
the error screen that replaces a page that threw.

## Installing Climbance

- **Install Climbance appears on the login page and under Help in Settings.**
  The browser can offer installation before either page opens. The app keeps
  the offer until the learner uses it. A browser offer works once.
- **The same button opens installation steps when the browser has no offer.**
  Safari on iPhone uses the share menu. The button disappears after a
  successful installation and stays hidden in the standalone window.
- **The manifest identifies the app by its root and opens Algorithms.**
  The root scope includes sign-in, practice and account pages. The viewport
  fits inside the screen edges so the workspace toolbar and footer stay
  within reach in the standalone window.

## Connectivity

- **Algorithms offers Open Fundamentals when problems cannot load and the
  device holds a study snapshot.** A device without material explains how
  to get it. Retry asks for the page again.
- **The account menu shows the last successful sync and any pending changes.**
  It shows offline availability once the worker controls the page and
  the learner has a saved snapshot and an eligible session.
  During an outage or a failed sync, a strip above the page also shows sync
  details and offers Retry sync. Reconnecting starts another pass.
- **The first sync can be incomplete.** A snapshot lets the learner read
  material before the first exchange of records succeeds. The last sync time
  advances only after the browser saves the reply.

## Navigation

- The main bar spans the window on every signed-in web page but a
  sitting or the lab, its logo over the sidebar. The logo opens the user's
  home: AI Engineering for a user the `lab` feature answers, and Algorithms
  Overview for another. Its link reads `Climbance home`. The theme menu and
  account menu sit at the right.
- The main links are AI Engineering, Algorithms and Fundamentals, in that
  order. AI Engineering is shown to a user whose `/api/me` names the `lab`
  feature. The browser keeps the last answer and draws the links from it, since
  a first link arriving late would move the others. A section stays selected on
  its detail and activity pages.
- **The section's pages sit in the frame's sidebar.** Algorithms' are
  Overview, Problems and Cards. Fundamentals lists Overview, then the
  released modules in the shared order. A reader arriving from a saved link
  then sees where the page sits.
  [Fundamentals home](../knowledge/home/README.md)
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
  tabs under the main bar. Each row scrolls to its selected entry, so a
  reader on the last module still sees which module is selected.
- **The logo's symbol reads in the brand colour, and its word in the text
  colour.** `../../brand.md` gives the logo and where the brand appears.

## Coding workspaces

- **A sitting fills the window under one toolbar, in place of the main
  bar.** The problem sitting, the recall and the lab share it. The editor
  needs the height.
- **The toolbar links back to the source.** Regular practice puts the
  problem title above its statement. Other workspaces show their title in
  the toolbar. Every toolbar opens with the brand's symbol at 24px, before
  the link back. The lab has no link back, since its symbol leads to the
  app's home. Session controls, the theme menu and the account menu follow.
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
- **On a phone, regular practice switches between Problem, Submissions and
  Code in one row of tabs.** An assisted sitting adds Assistant. Other
  workspaces stack their panels. The toolbar wraps its controls and hides
  the theme menu and the account menu, since the work needs the height. Long
  code scrolls within the editor.
- **A test's and a queue's question screens open on the same toolbar, and on
  a phone it keeps one row.** The theme menu and the account menu are
  hidden there, since the question needs the height. A status that does not
  fit beside the title goes under it, and the press stays at the top right.
- Sitting-specific controls and results are described on their pages.
  [Problem sitting](../problems/problem/README.md) ·
  [Recall](../cards/recall/README.md)

## Loading, errors and empty results

A pending read shows a loading state. A failed read identifies what could
not load and offers Retry. An empty result explains what the completed
read found.

## Theme

The theme menu offers System, Light and Dark. System is the default and
follows device changes even when the menu is hidden. Light and Dark stay
selected in this browser until the user changes the setting. Choosing
System clears the browser override.

## The account menu

- **The account menu opens from a round 32px avatar at the bar's right**,
  after the theme menu. The avatar shows the first letter of the account's
  address in capitals, in Ink: the primary colour, its letter in the colour
  on primary. A user no provider linked shows the first letter of the
  engine's id. An offline launch uses a person icon until the account
  details arrive. The avatar is labelled `Account` for a screen reader.
- **The account menu names who the session signs in as**, and holds the
  link to the settings and the sign-out. The header
  shows a 28px avatar, the address the provider verified and `Signed in`
  under it. A long address ends in an ellipsis. A user no provider linked
  reads `Signed in with no provider linked`, since the dev login mints no
  identity to carry an address.
- **The menu's rows are the standard menu rows, 32px tall at density -2.**
  The menu is 240px wide. Settings and the author pages for an author come
  first. A rule then sets Sign out apart, in the
  neutral text colour. Signing in again undoes a sign-out, and unsent
  records get a warning before anything is lost.
- **The menu leaves the engine's own id to the settings.** The id is needed
  only when the user writes to support, and the settings show it with a copy
  press.

## The error screen

- **A screen that throws is replaced by an error screen.** The screen says
  the error was reported, and offers Reload and Send feedback. Without it a
  throw in one screen leaves a blank page, and the user cannot tell a fault
  from a page still loading.
