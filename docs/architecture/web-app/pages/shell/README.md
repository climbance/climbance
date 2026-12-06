# The shell

The parts every signed-in page sits in: the navigation, the account menu, the
signed-in devices and the error screen that replaces a page that threw.

## Navigation

- The main bar spans the window on every signed-in web page but a
  sitting, its wordmark over the sidebar. The wordmark opens AI
  Engineering Overview. The scheme switch and account menu sit at the
  right.
- The main links are AI Engineering, Algorithms and Fundamentals, in that
  order. A section stays selected on its detail and activity pages.
- **The section's pages sit in the frame's sidebar.** AI Engineering's are
  Overview, Tasks and Drills. Algorithms' are Overview, Problems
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
- At phone width the wordmark shows its dot, and the main links scroll
  sideways when space runs out. The sidebar becomes a row of underlined
  tabs under the main bar. The native app uses bottom tabs.
- **The wordmark's dot reads in primary, the ink.** It is the main act's
  colour, so the name carries no second colour.
- **Deferred: a single brand accent on the wordmark's dot.** One colour kept
  for the name alone would set it apart from the ink. The decision waits on
  a brand of its own, which the engine does not have yet.

## Coding workspaces

- **A sitting fills the window under one toolbar, in place of the main
  bar.** The problem, cold and AI task sittings and the recall share it. The
  editor needs the height, and a cold sitting must not name the section's
  pages.
- **The toolbar links back to the source.** Regular practice puts the
  problem title above its statement. Other workspaces show their title
  and the wordmark's dot in the toolbar. Session controls, the scheme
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

- **The account menu names who the session signs in as**, and holds the
  link to the settings, the signed-in devices and the sign-out. The address the
  provider verified names the user, with the engine's own id under it. A user
  no provider linked is named by that id instead, since the dev login mints
  no identity to carry an address.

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
