# Web app

The web app serves AI Engineering, Algorithms and Knowledge. The routes
below link to each page's behavior. The flow docs give the steps across
pages, and the screen inventory covers web and mobile.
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
| [`pages/shell/`](pages/shell/README.md) | Navigation, shared layout, account controls and loading states |
| `pages/<section>/<page>/` | One page each, listed under `## The pages` |

## The structure

- **Algorithms** opens at `/algorithms`, and the app opens on it. Overview,
  Problems and Cards lead to the problem, drill and recall activities.
- **AI Engineering** opens at `/ai-engineering`. Overview leads to Tasks
  and AI Engineering Foundations. No navigation links to the section until
  its launch, as [the shell](pages/shell/README.md) gives, so a saved link
  alone opens its pages.
- **Knowledge** opens at `/knowledge`. Its home leads to released modules
  and the daily queue. Each module houses its lessons, exams and
  certifications. The module URLs are
  `/knowledge/ai-engineering`, `/knowledge/system-design`,
  `/knowledge/algorithms` and `/knowledge/python`.
- The account menu opens account controls and gives eligible users access
  to the web author area. [Author area](pages/author/README.md)

## The pages

`../core-package/knowledge/` gives the rules each knowledge page applies, and
`packages/core` computes every label and count the knowledge pages show.

The layout column names the shell around the page, one of the two layouts
`areas.md` gives. `Page frame` is the frame with the section's pages in its
sidebar. `Workspace` is a sitting's full window under its own toolbar.
Public pages use the page frame and open without a session. The author layout is
the page frame with the author area's pages in the sidebar, and it requires
an author account. The last column describes each page's behavior in detail.

| URL | Representative state or action | Layout | Page behavior |
|---|---|---|---|
| `/algorithms` | sees the next practice action and resumes work in progress | Page frame | [`practice/board`](pages/practice/board/README.md) |
| `/algorithms/problems` | picks a problem across every technique | Page frame | [`problems/listing`](pages/problems/listing/README.md) |
| `/algorithms/techniques/:technique` | picks a problem | Page frame | [`practice/technique`](pages/practice/technique/README.md) |
| `/algorithms/problems/:problemId` | reads the statement, solves, submits and claims, or reads a retired problem | Workspace | [`problems/problem`](pages/problems/problem/README.md) |
| `/algorithms/cold/:sittingId` | solves an unseen problem with nothing named, under a time limit | Workspace | [`practice/cold`](pages/practice/cold/README.md) |
| `/ai-engineering` | sees the next AI Engineering act, and opens Tasks or Fundamentals | Page frame | [`practice/ai-overview`](pages/practice/ai-overview/README.md) |
| `/ai-engineering/drills` | chooses a released drill kind, from a saved link alone | Page frame | [`practice/ai-task`](pages/practice/ai-task/README.md) |
| `/ai-engineering/drills/study` | answers a queue filtered to the selected drill kind | Page frame | [`knowledge/queue`](pages/knowledge/queue/README.md) |
| `/ai-engineering/tasks` | picks an AI task to sit at the desk | Page frame | [`practice/ai-task`](pages/practice/ai-task/README.md) |
| `/ai-engineering/tasks/:taskId` | writes a retriever, runs the visible set and grades it on the hidden set | Workspace | [`practice/ai-task`](pages/practice/ai-task/README.md) |
| `/algorithms/drills/judge` | judges one solution at a time, clean or flawed, and taps the wrong line | Page frame | [`cards/judging`](pages/cards/judging/README.md) |
| `/algorithms/drills/fill` | picks the line a form's blank needs, one form at a time | Page frame | [`cards/key-line`](pages/cards/key-line/README.md) |
| `/algorithms/cards` | reads where each card stands, and picks one | Page frame | [`cards/cards`](pages/cards/cards/README.md) |
| `/algorithms/cards/:slug` | reads a card and reveals its templates | Page frame | [`cards/card`](pages/cards/card/README.md) |
| `/algorithms/cards/:slug/recall` | opens the recall of the template the trainer draws | Workspace | [`cards/recall`](pages/cards/recall/README.md) |
| `/algorithms/cards/:slug/recall/:template` | reproduces one template from memory | Workspace | [`cards/recall`](pages/cards/recall/README.md) |
| `/knowledge` | continues the next queue, or picks another way in | Page frame | [`knowledge/home`](pages/knowledge/home/README.md) |
| `/knowledge/:module` | reads the topics, map and Foundations progress, and starts a filtered queue | Page frame | [`knowledge/module`](pages/knowledge/module/README.md) |
| `/knowledge/:module/:sub` | reads a subtopic's Foundations progress, lessons and related cards | Page frame | [`knowledge/subtopic`](pages/knowledge/subtopic/README.md) |
| `/knowledge/:module/study` | studies the module, topic or subtopic | Page frame | [`knowledge/queue`](pages/knowledge/queue/README.md) |
| `/knowledge/queue` | continues or reviews across active modules | Page frame | [`knowledge/queue`](pages/knowledge/queue/README.md) |
| `/knowledge/:module/exam` | takes a Foundations or certification exam | Page frame | [`knowledge/exam`](pages/knowledge/exam/README.md) |
| `/knowledge/:module/lessons/:lesson` | reads a lesson and marks it read | Page frame | [`knowledge/lesson`](pages/knowledge/lesson/README.md) |
| `/knowledge/:module/certifications` | reads where each certification stands | Page frame | [`knowledge/certifications`](pages/knowledge/certifications/README.md) |
| `/settings` | reads the account, sets the daily limit and the exam size, syncs, sends feedback, exports the record and deletes the account | Page frame | [`settings`](pages/settings/README.md) |
| `/login` | signs in | Public | [`login`](pages/login/README.md) |
| `/privacy` | reads the privacy policy | Public | [`privacy`](pages/privacy/README.md) |
| `/terms` | reads the terms of use | Public | [`terms`](pages/terms/README.md) |
| `/delete-account` | reads how to delete the account, and what is kept | Public | [`delete-account`](pages/delete-account/README.md) |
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
| `/`, `/start` | `/algorithms` |
| `/author/workflow` | `/author` |
| `/knowledge/modules/:module` | `/knowledge/:module` |
| `/knowledge/modules/:module/:sub` | `/knowledge/:module/:sub` |

The legacy Knowledge links translate the module slug to its public URL
segment and preserve the query and fragment.

- **A page's path names the record the page serves**, so a reload reaches the
  same page. `../api/README.md` gives how the server answers a path naming no
  file.
- **A page loads the record its path names.** The picked problem is read as its
  own record rather than found in the technique's candidates, since a page
  reached from two places would otherwise load a different list at each of
  them.

- **A page whose code file is gone reloads once, onto the new build.** Each
  page's code is a separate file named by its hash, and a deploy replaces every
  file. A tab loaded before the deploy then fails to fetch the next page it
  opens. The reload is kept to once per build, so a file missing from the new
  build too shows the error screen instead of reloading forever.

## What the browser keeps

- **The browser keeps a problem's unsent code and the chosen colour scheme.**
  The code is stored under the problem's id with the moment it was typed, so a
  reload restores what the user typed, and the next sitting can carry it as
  `../flows/drill-loop.md` gives. Other readings are fetched from the API.
- **The unsent code is keyed to the signed-in user, and signing out deletes
  it.** A browser can be shared between two accounts. The code a user has not
  submitted is that user's own, and the next account to sign in must not open
  it. The phone keys its copy the same way.
- **The knowledge module keeps a copy of its content and of the user's log in
  the browser too**, in IndexedDB. `../core-package/knowledge/store.md` gives
  why the native app and the web app keep the same copy.

## Rules a page holds, specified elsewhere

- A candidate is offered without its statement, since opening the problem
  serves it (`../flows/drill-loop.md`).
- A template's code is hidden until the user reveals it
  (`../content-repo/cards.md`).
- The editor proposes no name from the standard library or from the code already
  typed (`../flows/drill-loop.md`).
- A failing submission shows its first failing case whole, at whatever size
  (`../flows/drill-loop.md`).
- A card is offered beside a problem, and no sitting requires reading it
  (`../flows/drill-loop.md`).
