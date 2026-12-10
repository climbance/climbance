# The author's review

The author opens the author area, reads what waits for the author's hand, and
answers each waiting row with a command in the terminal. This page follows the
`author-review` journey in `../model.toml`. It starts at the author area's
inbox, at `/author`. It ends once each row under What waits on the inbox is
answered by its command. The learners' reports below those rows wait for no
command.

`../web-app/pages/author/README.md` gives the rules every author page shares,
and this page cites it rather than restating them. Each component below is
named by its id in `../model.toml`, and its file under `../api/` or `../cli/`
gives its rules.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Practise and solve](workflows.md#practise-and-solve) | Report a problem and decide whether to keep it |
| [Account and support](workflows.md#account-and-support) | Admit a user and establish a session<br>Send feedback and surface client or runner faults |
| [Author and publish content](workflows.md#author-and-publish-content) | Review outstanding work and content<br>Read product, generation, and spend figures<br>Check and review authored modules<br>Publish or retire a knowledge module<br>Publish cards<br>Generate and land algorithm problems<br>Attribute techniques to attempts and solutions<br>Match solutions to card templates<br>Rate and retime algorithm problems |
| [Evaluate and operate](workflows.md#evaluate-and-operate) | Score classifiers<br>Dispatch and record model calls |

## 1. Opening the author area

- **The hosted author pages require the signed-in user `CLIMB_AUTHOR_ID`
  names.** `../web-app/pages/author/README.md` gives the checks under Who
  sees them.
- **The author reads prod's figures from a local engine, through `just
  app-prod`.** The local engine reads prod's Postgres over the database
  tunnel, and the dev login signs in as `PROD_AUTHOR_ID`. The hosted pages
  read the same figures for the pinned author.
- **`author-reads` answers every author page's figures under
  `/api/author`**, read from the store on each load. No figure is stored, so
  each page shows the store as it stands.
- **A column left of every page names the inbox, then `Content`, then
  `Figures`.** The inbox's entry counts the rows under What waits that count
  something.
  [Author navigation](../web-app/pages/author/README.md#the-navigation)

## 2. The by-hand passes

- **The inbox opens on what waits, one row per kind of work.** Each row
  counts the items waiting and names the command that clears it. A press
  copies the command, and the author pastes it into the terminal.
  `../web-app/pages/author/inbox/README.md` gives each row's count.
- **`claim attempts --by-hand` counts eligible attempts for the signed-in
  author.** It takes one attempt per problem that still needs a user claim.
  `attempt-claims` appends an attempt claim with `source` `user`. Mastery and
  the eval set read the author's claims.
- **`match --by-hand` counts canonicals with candidate pairs left to review.**
  The pass appends a template match, and the ladder of each card is derived
  from the template matches.
- **`difficulty judge --write` rates served problems missing a judge rating
  under the standing correction.** The command reuses stored draws, as
  `../cli/difficulty/judge.md` describes.
  With no standing correction, fit one with `difficulty correct --write`.
- **A row counting nothing reads `clear`**, and stays on the page. A row that
  vanished could equally mean a figure that failed to load.

## 3. Problems and retirement requests

- **The `Needs attention` row counts the served problems carrying an
  attention flag.** The row links to `/author/problems?flag=any`.
  `../web-app/pages/author/problems/README.md` gives the five flags under
  Attention flags.
- **Each waiting retirement request reads as one row, newest first.**
  `retirement-requests` stored the request in the `sitting` journey, as
  `sitting.md` gives under step 6. A request waits while its problem is
  served and no keep came after it, and the row names no user.
- **A request's row links to the problem's row on the problems page.** The
  dialog there shows the statement, the solutions, the cases, the difficulty
  and the site outcomes. The author reads the problem before deciding.
- **The dialog's foot copies the commands acting on the problem**: retiring
  it as `defective`, retiring it as `copied`, keeping it served, and rating
  it by hand. Each
  command names the full id, so the command cannot match a second problem.
- **`climb problem --retire` prints the problem and its requests, then asks
  to confirm.** A retired problem is no longer served, and the request moves
  to the answered rows. `../api/problems.md` gives what a retirement changes.
- **`climb problem --keep` appends a keep, with the author's note.** The
  problem stays served, and each request sent before the keep moves to the
  answered rows as `kept`. A later request waits again.
  `../api/retirement-requests.md` gives the keep.
- **`climb problem --rate` stores a `user` difficulty rating.** A `user`
  rating stores no deviation, and is read as deviation zero.

## 4. The learners' reports

- **The feedback reads newest first, each note whole**, with the client and
  the page it was sent from. `feedback` stored each note in the `account`
  journey, as `account.md` gives. A note has no read state, so no command
  answers a note.
- **The answered retirement requests read below the waiting ones**, each
  naming the status its problem holds now, or `kept`.
- **The run faults read as a count per day and run kind for the last 30
  days**, then the latest faults with the runner's message. `run-faults`
  stored each fault in the `sitting` journey, and no fault names its user.
- **No command answers a note or a run fault, and neither counts in the
  navigation.** A fault is a sign that the sandbox or the runner failed, and
  fixing it is a change to the code.

## 5. Reviewing the content

- **The questions, the lessons, the cards and the problems pages list a whole
  bank at once.** Each item is drawn with the component a learner's page
  draws it with. `../web-app/pages/author/README.md` gives the content browser.
- **The browser only reads, and no press writes a log record.** A review
  therefore leaves the author's own schedule and board unchanged.
- **A change to a question, a lesson or a card is an edit in the content
  repository, then `climb seed`.** `seed` refreshes the content tables and
  retires each row a log record references, as `../cli/seed.md` gives.
- **`climb module reverify <module>` reruns due model witnesses.** It
  appends the results to the concept files and logs the model calls.
  [Seed and reverification](../cli/seed.md)
- **The cards page names each core template no solution displays as a gap.**
  The gap names the template the next `climb generate` run needs.

## 6. Reading the figures

- **The product page counts learners, acts and retention across users**, and
  lists no user. The author's own log is left out of every figure.
  `../web-app/pages/author/product/README.md` gives each count.
- **The generation page reads the drafts per writing state, the landing rate,
  the spend per landed problem and the corpus by template.** A held state's
  row names its oldest draft's age.
- **`climb generate --drafts` shows which drafts a resume can advance.**
  `--resume` reruns the first changed step or continues at the first
  unfinished step. A draft still waiting for a separating case can stay
  held, as `../cli/generation/states.md` describes.
- **`climb generate` writes new problems for a template.** Each landed
  problem then reads as `unrated` on the problems page until the next
  `difficulty judge` run rates the problem.
- **The spend page reads each part's model call cost for the last 30 days**,
  by the record citing each call. `../web-app/pages/author/spend/README.md`
  gives how a call is assigned to a part. A `climb module reverify` call reads
  as `uncited`, since its answer is stored in a file in `content/`.

## What each step stores, and what reads it

| Step | Stores | Read later by |
|---|---|---|
| Opening any author page | nothing | none |
| `claim attempts --by-hand` | an attempt claim with `source` `user`, on the author's attempt | `mastery`, crediting the techniques; the eval set |
| `match --by-hand` | a template match with `source` `user` | the ladder, in `cards-and-recall.md` |
| `difficulty judge --write` | new readable draws and a rating when enough draws exist | the standing difficulty; `mastery`, for the standing score |
| `climb problem --retire` | the problem's status and reason | `problems`, which stops serving it; `mastery`, which drops a defective problem's attempts; the inbox's answered requests |
| `climb problem --keep` | a keep with its note | the inbox, which reads the requests before it as answered; the problems page's `requested` flag |
| `climb problem --rate` | a difficulty rating with `source` `user` | the standing difficulty, as `difficulty judge` does |
| `climb module reverify` | Witness results in the concept files and model calls in the call log | The module check reads the results. The spend page counts the calls as `uncited`. |
| `climb seed` | the content tables and the concepts | `snapshot`, for the web app, in `knowledge-queue.md` and `first-run.md`; the questions page, for the concepts |
| `climb generate`, `--resume` | drafts, site outcomes, and each landed problem with its cases and solutions | the problem listing, in `sitting.md`; the generation and problems pages |

The learner journeys write the rows the inbox lists. `sitting.md` writes the
retirement requests and the run faults, and `account.md` writes the feedback.
