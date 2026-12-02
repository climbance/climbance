# The shell

The parts every signed-in page sits in: the navigation, the account menu, the
signed-in devices and the error screen that replaces a page that threw.

## Navigation

- The main bar uses the same centered reading width on signed-in web pages,
  including wide coding workspaces. The wordmark opens AI Engineering
  Overview. The scheme switch and account menu sit at the right.
- The main links are AI Engineering, Algorithms and Knowledge, in that
  order. A section stays selected on its detail and activity pages.
- Submenus sit above the title on AI Engineering Overview, Tasks and
  Drills, and on Algorithms Overview, Techniques, Problems and Cards.
  Knowledge shows its submenu on Home, module and subtopic pages. It lists
  released modules in the shared order.
  [Knowledge home](../knowledge/home/README.md)
- A workspace or drill can keep the main section selected and use a back
  link in place of a submenu. The link names the source when a page has
  several entry points, as when a problem opens from a card or a listing.
- At phone width the wordmark shows its dot, and the main links scroll
  sideways when space runs out. The native app uses bottom tabs.

## Coding workspaces

Problem and AI task sittings share a wide workspace and a compact sticky
header. The header groups the back link with the title and wraps controls
as space narrows. On wide screens the brief goes on the left and the
editor and its actions on the right. Assisted problems can use a third
column for the assistant.

At narrow widths the brief stacks above the editor and its actions. The
action row wraps and long code scrolls within the editor. Sitting-specific
controls and results are described on their pages.
[Problem sitting](../problems/problem/README.md) ·
[AI task](../practice/ai-task/README.md)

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
