# Web app

The web app serves AI Engineering, Algorithms and Fundamentals. The routes
below link to each page's behavior. The flow docs give the steps across pages,
and the screen inventory lists every screen.
[Flows](../flows/) · [Screen inventory](../core-package/screens.md)

Use temporary sketches when they help resolve an open design question.
Record shared layout decisions in the shell and lasting behavior in the
page or journey that owns it.

| File | Holds |
|---|---|
| [`areas.md`](areas.md) | A page's areas: the header, the body, the act, rows, panels and sections |
| [`design-system.md`](design-system.md) | The tokens, the colours, the type and code, the components and the copy |
| [`diagrams.md`](diagrams.md) | How a diagram and a markdown table in authored prose read |
| [`brand.md`](brand.md) | The logo, the brand colour and the places the brand appears |
| [`browser-tests.md`](browser-tests.md) | The tests that run in a real browser: which belong there, how a run works and why Playwright |
| [`pages/shell/`](pages/shell/README.md) | Navigation, shared layout, account controls and loading states |
| `pages/<section>/<page>/` | One page each, listed under `## The pages` |

## The structure

- **Algorithms** opens at `/algorithms`, and the app opens on it for a
  user without the lab. Overview, Problems and Cards lead to the problem, drill
  and recall activities.
- **Fundamentals** opens at `/knowledge`. Its home leads to released modules
  and the daily queue. Each module houses its lessons and its test.
  The module URLs are
  `/knowledge/ai-engineering`, `/knowledge/system-design`,
  `/knowledge/algorithms` and `/knowledge/python`.
  A published slug that matches one of these URL names or `queue` gets
  a leading `~`. For example, the module with slug `python` opens at
  `/knowledge/~python`, while `/knowledge/python` opens `py`.
- **AI Engineering** opens at `/ai-engineering`, and the app opens on it for a
  user with the lab. Its home leads to the lab. The section is shown to the
  users the `lab` feature answers, the author alone for now.
- The account menu opens account controls and gives eligible users access
  to the web author area. [Author area](pages/author/README.md)

## The pages

`../core-package/knowledge/` gives the rules each knowledge page applies, and
`packages/core` computes every label and count the knowledge pages show.

The layout column names the shell around the page, one of the two layouts
`areas.md` gives. `Page frame` is the frame with the section's pages in its
sidebar. `Workspace` is the full window under a toolbar of its own.
Public pages use the page frame and open without a session. The author layout is
the page frame with the author area's pages in the sidebar, and it requires
an author account. The last column describes each page's behavior in detail.

| URL | Representative state or action | Layout | Page behavior |
|---|---|---|---|
| `/algorithms` | sees the next practice action and resumes work in progress | Page frame | [`practice/board`](pages/practice/board/README.md) |
| `/algorithms/problems` | picks a problem across every technique | Page frame | [`problems/listing`](pages/problems/listing/README.md) |
| `/algorithms/techniques/:technique` | picks a problem | Page frame | [`practice/technique`](pages/practice/technique/README.md) |
| `/algorithms/problems/:problemSlug` | reads the statement, tests code and reviews submissions, or sees a retirement notice | Workspace | [`problems/problem`](pages/problems/problem/README.md) |
| `/algorithms/cards` | reads where each card stands, and picks one | Page frame | [`cards/cards`](pages/cards/cards/README.md) |
| `/algorithms/cards/:slug` | reads a card and reveals its templates | Page frame | [`cards/card`](pages/cards/card/README.md) |
| `/algorithms/cards/:slug/recall` | opens the recall of the template the trainer draws | Workspace | [`cards/recall`](pages/cards/recall/README.md) |
| `/algorithms/cards/:slug/recall/:template` | reproduces one template from memory | Workspace | [`cards/recall`](pages/cards/recall/README.md) |
| `/knowledge` | continues the next queue, or picks another way in | Page frame | [`knowledge/home`](pages/knowledge/home/README.md) |
| `/knowledge/:module` | reads the topics, map and Foundations progress, and starts a filtered queue | Page frame | [`knowledge/module`](pages/knowledge/module/README.md) |
| `/knowledge/:module/:sub` | reads a subtopic's lessons and marks each read, with its Foundations progress and related cards | Page frame | [`knowledge/subtopic`](pages/knowledge/subtopic/README.md) |
| `/knowledge/:module/study` | studies the module, topic or subtopic | Page frame | [`knowledge/queue`](pages/knowledge/queue/README.md) |
| `/knowledge/queue` | continues or reviews across active modules | Page frame | [`knowledge/queue`](pages/knowledge/queue/README.md) |
| `/knowledge/:module/exam` | takes a test, then reads its results | Page frame | [`knowledge/test`](pages/knowledge/test/README.md) |
| `/knowledge/:module/lessons/:lesson` | redirects to the lesson's subtopic, at the lesson | Page frame | [`knowledge/subtopic`](pages/knowledge/subtopic/README.md) |
| `/ai-engineering` | opens the lab | Page frame | [`lab`](pages/lab/README.md) |
| `/ai-engineering/lab` | leads to the lab last used | Workspace | [`lab`](pages/lab/README.md) |
| `/ai-engineering/lab/:labId` | edits a system's workers, sends a request and compares it with the one before | Workspace | [`lab`](pages/lab/README.md) |
| `/settings` | reads the account, sets the daily limit and the exam size, syncs, sends feedback, exports the record and deletes the account | Page frame | [`settings`](pages/settings/README.md) |
| `/login` | signs in | Public | [`login`](pages/login/README.md) |
| `/privacy` | reads the privacy policy | Public | [`privacy`](pages/privacy/README.md) |
| `/terms` | reads the terms of use | Public | [`terms`](pages/terms/README.md) |
| any other path | reads that no page is there | Page frame | [`not-found`](pages/not-found/README.md) |
| `/author` | reads the by-hand passes, the requests, the feedback and the run faults | Author | [`author/inbox`](pages/author/inbox/README.md) |
| `/author/questions` | reads one module's questions at once, each as answered | Author | [`author/questions`](pages/author/questions/README.md) |
| `/author/lessons` | reads one module's lessons, each whole | Author | [`author/lessons`](pages/author/lessons/README.md) |
| `/author/cards` | reads every card, its templates revealed | Author | [`author/cards`](pages/author/cards/README.md) |
| `/author/problems` | reads every problem, served or retired, with its solutions and cases | Author | [`author/problems`](pages/author/problems/README.md) |
| `/author/product` | reads the learners, the acts per day and the retention | Author | [`author/product`](pages/author/product/README.md) |
| `/author/generation` | reads the drafts, the landing rate, the spend per landed problem and the corpus | Author | [`author/generation`](pages/author/generation/README.md) |
| `/author/spend` | reads what each part's model calls cost | Author | [`author/spend`](pages/author/spend/README.md) |

## Paths

| Old or entry URL | Destination |
|---|---|
| `/`, `/start` | `/ai-engineering` for a user the `lab` feature answers, else `/algorithms` |
| `/author/workflow` | `/author` |

- **A page's path names the record the page serves**, so a reload reaches the
  same page. `../api/README.md` gives how the server answers a path naming no
  file.
- **A page loads the record its path names.** The picked problem is read as its
  own record rather than found in the technique's candidates, since a page
  reached from two places would otherwise load a different list at each of
  them.

## Offline startup and updates

- **The production build gives the service worker a list of public files**
  with an integrity hash for each. The list includes the page, scripts for
  unopened routes, styles, icons and fonts. The worker fetches them without
  credentials. Requests under `/api` always go to the server.
- **An install keeps one complete build.** The worker adds the files in one
  cache operation. A missing file, an interrupted download or HTML in place
  of a script fails the install. The previous worker continues to serve its
  own page for navigation and its own assets.
- **A new build waits for the last window using the old one to close.**
  Activation removes only older app caches. A failed script load offers
  Reload on the error screen and leaves the decision to the learner.
- **The browser check runs from `web/` with `node tests/offline.mjs`.**
  It uses the Puppeteer installation in `tools/diagrams` and Chrome for
  Testing. A loopback server switches between two builds while two windows
  share a draft and an unsent answer.

## What the browser keeps

- **The browser keeps a problem's unsent code and the chosen colour scheme.**
  The code is stored under the problem's id with the moment it was typed, so a
  reload restores what the user typed, and the next sitting can carry it as
  `../flows/drill-loop.md` gives. Other readings are fetched from the API.
- **The unsent code is keyed to the signed-in user, and signing out deletes
  it.** A browser can be shared between two accounts. The code a user has not
  submitted is that user's own, and the next account to sign in must not open
  it.
- **The knowledge module keeps a copy of its content and of the user's log in
  the browser too**, in IndexedDB. `../core-package/knowledge/store.md` gives
  the copy.
