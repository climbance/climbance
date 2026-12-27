# Architecture

These docs describe how the engine works and why. User and operator guides
describe behavior available today.

An agreed design can be recorded before it ships. Mark the relevant paragraph
**Planned**, or group related changes under a **Planned** heading on the
component's existing page. When the behavior ships, verify the description
and remove the label in the same change.

If a description disagrees with the code, check the design decision, the
implementation and its tests. Correct stale guidance or fix the code and add
a regression test for the intended rule.

## Architecture decisions

The records explain accepted choices. The views below show the current
implementation.

- [0001. One modular application](decisions/0001-one-application.md).
- [0002. Separate admission](decisions/0002-execution-isolation.md).
- [0003. Lab history on the server](decisions/0003-run-replay.md).

<!-- generated from model.toml by `just model-views`, never edited -->

## Views

A dashed arrow reads and leaves its target unchanged. A solid arrow writes,
or starts a run.

The engine's context: who uses it and what it reaches outside itself.

```mermaid
flowchart TB
    engine["Climbance<br/>Serves generated problems, judges each submission against the problem's own cases, and schedules what to practise next."]
    learner["Learner<br/>Solves problems, recalls templates and answers questions, in a browser."]
    author["Author<br/>Generates and reviews the corpus, authors the content and deploys the engine."]
    identity_providers["Google and GitHub<br/>Hold each identity and its login; the engine stores no password."]
    model_router["Model router<br/>Reaches every model served over an API as chat completions, each request pinned to one endpoint."]
    subscriptions["Claude and ChatGPT subscriptions<br/>Answer generation's call sites through the claude -p and codex exec CLIs, on the author's own plans."]
    content_repo["Content repository<br/>The private repository of authored cards and modules under content/, seeded into the store."]
    image_registry["Image registry<br/>Holds the engine's image, published after CI checks on main and pulled by digest."]
    offsite_dumps["Off-server dump storage<br/>Keeps the scheduled database dumps away from the storage the database lives on."]
    learner -->|"practises in a browser [a web browser]"| engine
    author -->|"generates, reviews and seeds [a terminal]"| engine
    author -->|"authors cards and modules [git]"| content_repo
    engine -.->|"runs the sign-in flow [OpenID Connect, OAuth]"| identity_providers
    engine -.->|"pulls the submission image by digest, through the host's daemon [docker pull]"| image_registry
    engine -.->|"sends each call an assisted sitting's assistant makes, and each call a lab's worker makes [chat completions]; sends every model call served over an API [chat completions]; sends each request, pinned to one endpoint"| model_router
    engine -.->|"sends generation's calls [claude -p, codex exec]; runs each call through a CLI, pinned to its version"| subscriptions
    engine -.->|"seeds cards, modules and challenges from content/"| content_repo
    image_registry -->|"supplies the image the server deploys [docker pull by digest]"| engine
    engine -->|"is dumped on a schedule and copied off the server [pg_dump]"| offsite_dumps
```

The engine's containers: what runs on its own, and what each talks to.

```mermaid
flowchart TB
    learner["Learner<br/>Solves problems, recalls templates and answers questions, in a browser."]
    author["Author<br/>Generates and reviews the corpus, authors the content and deploys the engine."]
    identity_providers["Google and GitHub<br/>Hold each identity and its login; the engine stores no password."]
    model_router["Model router<br/>Reaches every model served over an API as chat completions, each request pinned to one endpoint."]
    subscriptions["Claude and ChatGPT subscriptions<br/>Answer generation's call sites through the claude -p and codex exec CLIs, on the author's own plans."]
    content_repo["Content repository<br/>The private repository of authored cards and modules under content/, seeded into the store."]
    image_registry["Image registry<br/>Holds the engine's image, published after CI checks on main and pulled by digest."]
    offsite_dumps["Off-server dump storage<br/>Keeps the scheduled database dumps away from the storage the database lives on."]
    subgraph engine["Climbance"]
        web_app["Web app<br/>Vite, React and TypeScript, built to static files; the pages a learner uses in a browser."]
        core_package["Shared core<br/>packages/core: the knowledge module's rules and each screen's labels and acts, imported by the web app."]
        shared_editor["Shared editor<br/>packages/editor: the CodeMirror setup for editing Python, imported by the web app."]
        proxy["Caddy<br/>Terminates TLS, keeps the certificates on a volume, and passes every request to the API."]
        api["API<br/>Python and FastAPI: answers JSON under /api, serves the web app's files, signs users in and records the log."]
        broker["Broker<br/>Holds the container runtime's socket, admits one submission and up to four lab sessions at a time, and starts each one's sandbox."]
        sandbox["Sandbox<br/>One container per run under gVisor, no network, read-only root; its entry process forks a child per case, or loads a lab session's workers."]
        database["Postgres<br/>The one store: the corpus, the content, every user's log and the call log."]
        cli["Command line<br/>climb, run by the author off the server: generation, the by-hand passes, seeding, difficulty ratings and the corpus copy; it runs each draft's solutions in a local subprocess, never through the broker."]
    end
    learner -->|"practises in a browser [a web browser]"| web_app
    author -->|"generates, reviews and seeds [a terminal]"| cli
    author -->|"authors cards and modules [git]"| content_repo
    web_app -.->|"imports the rules and screens [npm workspace]"| core_package
    web_app -.->|"imports the editor setup [npm workspace]"| shared_editor
    web_app -->|"sends JSON with the session cookie [HTTPS]"| proxy
    proxy -->|"passes every request [HTTP]"| api
    api -.->|"serves the built files [HTTP]"| web_app
    api -.->|"runs the sign-in flow [OpenID Connect, OAuth]"| identity_providers
    api -->|"reads and writes the store [SQLAlchemy Core]"| database
    api -->|"asks for one run: code, arguments, cap [HTTP, private network]"| broker
    broker -->|"starts one container per run, the run on standard input [docker run -i]"| sandbox
    broker -.->|"pulls the submission image by digest, through the host's daemon [docker pull]"| image_registry
    api -.->|"sends each call an assisted sitting's assistant makes, and each call a lab's worker makes [chat completions]"| model_router
    cli -.->|"sends every model call served over an API [chat completions]"| model_router
    cli -.->|"sends generation's calls [claude -p, codex exec]"| subscriptions
    cli -->|"writes the corpus and the by-hand records [SSH tunnel]"| database
    cli -.->|"seeds cards, modules and challenges from content/"| content_repo
    image_registry -->|"supplies the image the server deploys [docker pull by digest]"| api
    database -->|"is dumped on a schedule and copied off the server [pg_dump]"| offsite_dumps
```

The Web app's components, and what each reads and writes.

```mermaid
flowchart TB
    core_package["Shared core<br/>packages/core: the knowledge module's rules and each screen's labels and acts, imported by the web app."]
    shared_editor["Shared editor<br/>packages/editor: the CodeMirror setup for editing Python, imported by the web app."]
    api["API<br/>Python and FastAPI: answers JSON under /api, serves the web app's files, signs users in and records the log."]
    subgraph web_app["Web app"]
        web_shell["Web shell<br/>The navigation, the account menu, the error screen, the settings and the pages under no section."]
        web_author["Web author pages<br/>The author area: the inbox, the content browser, and the product, generation and spend pages."]
        web_design_system["Web design system<br/>The tokens, the shadcn components and the shared shapes every web page is built from."]
        web_areas["Web page areas<br/>The header, the body, the act, the panels and the section bar a web page is laid out in."]
        web_lab["Web lab<br/>The AI Engineering home, where a lab is started, and the lab: a system drawn on a canvas, over its latest answer and beside the part selected on it."]
        web_practice["Web practice pages<br/>The board, a technique's problems and the problem listing."]
        web_cards["Web card pages<br/>The cards, a card's ladder and templates, and a recall."]
        web_sitting["Web sitting<br/>A picked problem's page: its record, the statement, the editor, the timer, the submissions, the review and the retirement request."]
        web_knowledge["Web knowledge pages<br/>The knowledge home, a module, a subtopic, a queue, a test and the lessons."]
        web_knowledge_store["Web knowledge store<br/>Keeps the browser's copy of the content and the user's log in IndexedDB, and runs the sync loop."]
    end
    web_author -.->|"reads each author page's figures"| api
    web_author -.->|"draws the author pages' labels"| core_package
    web_lab -->|"starts, reads and edits the labs, and sends requests through them"| api
    web_lab -.->|"edits a draft in the sitting's editor"| web_sitting
    web_lab -.->|"draws the lab's labels"| core_package
    web_knowledge -.->|"draws what each knowledge screen says; runs a queue or an exam"| core_package
    web_knowledge -.->|"reads the copy and starts a sync"| web_knowledge_store
    web_knowledge_store -.->|"runs the sync over the browser's copy"| core_package
    web_practice -.->|"draws the board and the listing"| core_package
    web_cards -.->|"draws the cards and their ladders; runs a recall"| core_package
    web_cards -.->|"types a recall in the sitting's editor"| web_sitting
    web_sitting -.->|"runs the sitting's clock and submissions"| core_package
    web_sitting -.->|"imports the editor setup"| shared_editor
    web_shell -.->|"reads the export and the deletion"| core_package
    web_areas -.->|"reads a page's readings and its sections"| core_package
    web_design_system -.->|"reads how code wraps, and the shape of each table and diagram"| core_package
```

The Shared core's components, and what each reads and writes.

```mermaid
flowchart TB
    web_app["Web app<br/>Vite, React and TypeScript, built to static files; the pages a learner uses in a browser."]
    subgraph core_package["Shared core"]
        knowledge_schedule["Schedule<br/>Replays FSRS over a user's answers, rates each one, and reads each question's state."]
        gating["Gating<br/>Reads the levels, the groups and the prerequisite graph from the snapshot, and opens each group's new questions."]
        queues["Queues<br/>Picks each queue's next question under the daily limit and module availability."]
        exams["Exams<br/>Samples a level exam from one module's open groups, and scores it by topic once it ends."]
        baseline_tests["Baseline tests<br/>Samples a topic's baseline test, and asks its questions again as the delayed test."]
        client_store["Store and sync<br/>Names the records a client keeps, folds them into the learner, and syncs the outbox with the engine."]
        answering["Answering<br/>Runs a queue or an exam one question at a time: the reply, its grade, and the result each answer shows."]
        knowledge_screens["Knowledge screens<br/>Computes what the knowledge home, a module, its map, a subtopic and the lessons say."]
        practice_screens["Practice screens<br/>Computes what the board, the cards and the listing say, each page's readings and sections, and the author pages' labels."]
        core_sitting["Sitting controller<br/>Drives practice on a problem: the timer controls, test runs, submissions and their results."]
        core_recall["Recall trainer<br/>Draws the template a recall reproduces, and offers its hints in order."]
        core_account["Account<br/>Exports the record, deletes the account, sends feedback, and holds the privacy policy and the terms of use."]
        drawing["Code and diagrams<br/>Wraps code to a width, shapes the tables and the diagrams authored prose holds, and holds the brand's marks."]
    end
    web_app -.->|"draws the author pages' labels; draws the lab's labels; draws the board and the listing; draws the cards and their ladders; reads a page's readings and its sections"| practice_screens
    queues -.->|"reads each question's state"| knowledge_schedule
    queues -.->|"reads the open groups"| gating
    exams -.->|"reads which groups are open"| knowledge_schedule
    exams -.->|"reads each topic's title"| gating
    baseline_tests -.->|"samples the questions as an exam does"| exams
    client_store -.->|"reads module statuses and settings"| queues
    answering -.->|"draws the next question"| queues
    answering -.->|"runs a baseline or a delayed test"| baseline_tests
    answering -.->|"runs an exam"| exams
    answering -->|"appends each answer to the outbox"| client_store
    knowledge_screens -.->|"counts what each queue serves"| queues
    knowledge_screens -.->|"reads the groups and the prerequisite graph"| gating
    practice_screens -.->|"reads the account the navigation names"| core_account
    web_app -.->|"draws what each knowledge screen says"| knowledge_screens
    web_app -.->|"runs a queue or an exam"| answering
    web_app -.->|"runs the sync over the browser's copy"| client_store
    web_app -.->|"runs a recall"| core_recall
    web_app -.->|"runs the sitting's clock and submissions"| core_sitting
    web_app -.->|"reads the export and the deletion"| core_account
    web_app -.->|"reads how code wraps, and the shape of each table and diagram"| drawing
```

The API's components, and what each reads and writes.

```mermaid
flowchart TB
    identity_providers["Google and GitHub<br/>Hold each identity and its login; the engine stores no password."]
    web_app["Web app<br/>Vite, React and TypeScript, built to static files; the pages a learner uses in a browser."]
    broker["Broker<br/>Holds the container runtime's socket, admits one submission and up to four lab sessions at a time, and starts each one's sandbox."]
    database["Postgres<br/>The one store: the corpus, the content, every user's log and the call log."]
    subgraph api["API"]
        sitting["Sitting<br/>Groups a user's submissions and test runs on a problem into sittings, by a gap or a timer start; keeps the timer the user starts, and the assisted sittings' records."]
        submission["Submission<br/>Takes a user's code for a problem, refuses it past the run caps, and mints the attempt carrying the result; runs the code on cases the user chose, minting no attempt; reads the user's submissions back."]
        runner["Runner<br/>Runs code against a problem's cases, through the broker or the local subprocess, and reads each case's outcome."]
        run_faults["Run faults<br/>Counts practice runs at admission and stores faults when the sandbox returns no verdict."]
        attempt_log["Attempt log<br/>Appends each attempt and its attempt verification; private to the user."]
        attempt_claims["Attempt claims<br/>Stores which techniques an attempt's code used, the user's claim standing over the classifier's."]
        self_labels["Self-labels<br/>Stores the user's verdict on why an attempt went the way it did, as a failure mode."]
        template_schedule["Template schedule<br/>Replays each template's FSRS state from its reviews: recall attempts and sittings on problems written for it."]
        card_states["Card states<br/>Derives each card's state, from not started to graduated or lapsed, from the log on every read."]
        mastery["Mastery<br/>Replays each technique's ability by Glicko-1 from the log on every read."]
        pick["Pick<br/>Names the next item: a template and the act that reviews it, read from the three folds."]
        predictions["Predictions<br/>Stores what each pick expected, from FSRS and from mastery, before the user acts on it."]
        snapshot["Snapshot<br/>Serves the seeded content to the web app as one document, revalidated by its ETag."]
        knowledge_sync["Knowledge sync<br/>Stores a client's sync lines, refusing each line that names unknown content, and returns the user's records since a cursor."]
        knowledge_log["Knowledge log<br/>The eight append-only tables of the user's knowledge log: answers, stints, focuses and the rest."]
        problems["Problems<br/>Reads a problem from the corpus: its statement, its templates and its test cases."]
        card_runs["Card runs<br/>Stores that a card was started, and the probes the start gave it."]
        recall["Recall<br/>Runs a template typed from memory against the template's cases, and stores the recall attempt."]
        retirement_requests["Retirement requests<br/>Stores a user's request that a problem be retired, for the author to read, and the author's keep answering it."]
        feedback["Feedback<br/>Stores a user's note to the author, naming the client and the page."]
        sign_in["Sign-in<br/>Runs the provider flow, admits a new user under the daily pace and the ceiling, and keeps each browser's session."]
        lab["Lab<br/>Keeps each user's labs, answers the routes under /api/lab and /api/labs for the users the lab feature answers, runs each request through a system of workers in the sandbox, and records it."]
        author_reads["Author reads<br/>Answers the author pages' figures under /api/author from stored records, for the configured author or the local dev login."]
    end
    sign_in -.->|"runs the sign-in flow [OpenID Connect, OAuth]"| identity_providers
    web_app -->|"starts, pauses and stops the timer"| sitting
    web_app -->|"submits code for the problem; runs it on the cases the user chose"| submission
    submission -->|"reads the running timer"| sitting
    submission -->|"runs the code against the problem's cases"| runner
    runner -->|"asks for one run: code, arguments, cap"| broker
    lab -->|"opens a session of workers"| broker
    runner -->|"records a run that answered nothing"| run_faults
    submission -.->|"reserves a run under the caps"| run_faults
    submission -->|"appends the attempt and its verification"| attempt_log
    submission -->|"appends each test run"| database
    template_schedule -.->|"replays each sitting's verdict as a review"| attempt_log
    card_states -.->|"reads which rungs are solved"| attempt_log
    card_states -.->|"reads the recall probability of a spaced check"| template_schedule
    mastery -.->|"scores execution per sitting"| attempt_log
    mastery -.->|"credits the techniques an attempt used"| attempt_claims
    mastery -.->|"reads the failure mode"| self_labels
    mastery -.->|"reads each problem's standing score"| problems
    web_app -->|"asks for the next item"| pick
    pick -.->|"reads each template's FSRS state"| template_schedule
    pick -.->|"reads each card's state and next check"| card_states
    pick -.->|"reads each technique's mastery"| mastery
    pick -->|"stores what the pick expected"| predictions
    attempt_log -->|"appends to the user's log"| database
    sitting -->|"revises the timer and a stored sitting in place"| database
    predictions -->|"appends each prediction"| database
    attempt_claims -->|"appends each claim"| database
    self_labels -->|"appends each label"| database
    web_app -.->|"loads the content"| snapshot
    web_app -->|"syncs answers and sessions"| knowledge_sync
    knowledge_sync -->|"appends each line"| knowledge_log
    knowledge_log -->|"appends to the user's knowledge log"| database
    snapshot -.->|"reads the seeded content"| database
    runner -.->|"reads the problem's cases"| problems
    problems -.->|"reads the corpus"| database
    web_app -->|"starts a card"| card_runs
    card_runs -->|"appends each card run"| database
    card_states -.->|"reads when each run began and its probes"| card_runs
    card_runs -.->|"draws the probes from the technique's problems"| problems
    card_runs -.->|"reads which problems the user attempted"| attempt_log
    web_app -.->|"reads a card's ladder and its state"| card_states
    card_states -.->|"reads which rungs a sitting skipped, from the derived sittings"| sitting
    web_app -->|"types a template from memory"| recall
    recall -->|"runs the typed form against the template's cases"| runner
    recall -->|"appends each recall attempt"| database
    template_schedule -.->|"replays each recall attempt as a review"| recall
    web_app -->|"asks for a problem's retirement"| retirement_requests
    retirement_requests -->|"appends each request"| database
    web_app -->|"sends a note to the author"| feedback
    feedback -->|"appends each note"| database
    web_app -.->|"reads each author page's figures"| author_reads
    web_app -->|"starts, reads and edits the labs, and sends requests through them"| lab
    author_reads -.->|"counts and lists the store's records"| database
    web_app -->|"signs in and out"| sign_in
    sign_in -->|"stores the users, identities and sessions"| database
```

The Command line's components, and what each reads and writes.

```mermaid
flowchart TB
    model_router["Model router<br/>Reaches every model served over an API as chat completions, each request pinned to one endpoint."]
    subscriptions["Claude and ChatGPT subscriptions<br/>Answer generation's call sites through the claude -p and codex exec CLIs, on the author's own plans."]
    content_repo["Content repository<br/>The private repository of authored cards and modules under content/, seeded into the store."]
    database["Postgres<br/>The one store: the corpus, the content, every user's log and the call log."]
    subgraph cli["Command line"]
        classifier["Classifier<br/>Reads an attempt's code and claims the techniques it used, filling what no user claimed."]
        eval_set["Eval set<br/>Holds the hand-claimed attempts adjudicated against a frontier model, and scores each classifier configuration against them."]
        generation["Generation<br/>Writes each problem through its six call sites, and lands it with its cases and its solutions."]
        difficulty["Difficulty<br/>Judges each statement's rating, corrects it to the contest scale on the anchors, and stores each problem's rating."]
        seed["Seed<br/>Reads the authored cards, modules and challenges from content/, and refreshes the content tables from them."]
        seam_checks["Seam checks<br/>Lists the stored rows breaking each hand-off between two features, read-only."]
        matcher["Matcher<br/>Reads a canonical beside its statement and names the card templates it displays."]
        calls["Calls<br/>Sends every model call through one transport, each pinned to one endpoint, and appends it to the call log."]
    end
    seed -.->|"seeds cards, modules and challenges from content/"| content_repo
    seed -->|"refreshes the content tables"| database
    classifier -->|"asks which techniques the code used"| calls
    classifier -->|"appends a machine attempt claim"| database
    eval_set -->|"scores a configuration's claims against the set"| classifier
    eval_set -.->|"reads the blind claims and the frontier's claims"| database
    matcher -->|"asks which templates a solution displays"| calls
    matcher -->|"appends a machine template match"| database
    generation -->|"sends each call site's prompt"| calls
    generation -->|"revises the drafts and lands each problem"| database
    difficulty -->|"asks the judge for each draw, and each panel member for a solution"| calls
    difficulty -->|"appends the draws, the corrections and the ratings"| database
    seed -->|"asks each panel model for a claim's model witness"| calls
    seam_checks -.->|"reads the rows breaking each seam rule"| database
    calls -.->|"sends each request, pinned to one endpoint"| model_router
    calls -.->|"runs each call through a CLI, pinned to its version"| subscriptions
    calls -->|"appends each call to the call log"| database
```

<!-- end of the generated views -->

## Shape

The engine is public and the content is private. Everything the practice loop
reads is local to the engine, which never contacts external platforms.

Consequence: no third-party dependency in the drill loop.

**Problems are the product's own, and the engine writes them.** A statement
scraped from a platform cannot ship, which forces the question of where
problems come from. The answer is a capability of the engine rather than a
licence fix.

**The engine is the platform.** It serves a generated problem, times the
sitting, runs the submission against the problem's own test cases, and records
the verdict. Python only: a canonical is Python, the test cases are
Python-shaped, and a second language is a runner rather than a record change.

**The engine is a learning platform, not a competitive one.** A verdict is
evidence about the user's own practice and ranks the user against nobody. A
solver who games a verdict misleads only their own board. So the drill loop
shows what helps a solver debug, and does not guard a verdict against the
solver.
## Where the rest lives

This file holds the views and the shape of the engine. The files beside it
specify everything else, in a folder per element of `model.toml`. A container
or a system with parts is a folder whose `README.md` holds its own boundary,
and each component is a file named by its id.

| Path | Holds |
|---|---|
| [`model.toml`](model.toml) | The engine's elements as one model: each element's stable id, its role, the doc that specifies it, the source files it owns, its relations, each flow as an ordered list of them, each machine as its states and transitions, and each user journey. The views above, each flow's diagram and each machine's state diagram in its page, and the journeys' table are generated from it |
| [`modules.md`](modules.md) | The engine's Python packages and the imports between them, grouped by the containers whose code reaches each package. Generated from `src/climb` and `model.toml` |
| [`client-modules.md`](client-modules.md) | The web app's TypeScript modules and the imports between them, then the shared packages per file. Generated from the workspaces' sources |
| [`decisions/`](decisions/) | The architecture decision records: each accepted choice with its context, alternatives and consequences |
| [`concepts/terms/`](concepts/terms/) | Every word this project gives its own meaning, a file per group |
| [`concepts/invariants.md`](concepts/invariants.md) | The properties the system holds at all times |
| [`concepts/repo-constraints.md`](concepts/repo-constraints.md) | How this repo is built, the meta-rule, and the calibration corpus |
| [`concepts/deployment.md`](concepts/deployment.md) | The one server: its storage, the dumps, the journal, the deploy, the secrets and the tunnel |
| [`concepts/machine-records.md`](concepts/machine-records.md) | What a model-written record carries, and content a session writes |
| [`concepts/log-records.md`](concepts/log-records.md) | What every log record carries, one user's log, export and erasure |
| [`concepts/working-with-ai.md`](concepts/working-with-ai.md) | Checking and steering a model's work on every track: the catalogue of exercises, their records, the mastery rule and the assistant in a sitting |
| [`concepts/techniques.md`](concepts/techniques.md) | The technique vocabulary and how a technique is claimed |
| [`concepts/design-witness.md`](concepts/design-witness.md) | The discrete-event witness core a System Design trade-off claim is proved with: its kernel, its component kinds, what a run reports, Little's law on every run, the acceptance rule and the analytic checks |
| [`concepts/design-witness-overturns.md`](concepts/design-witness-overturns.md) | How often the witness overturns, refuses or confirms a trade-off key written from premises alone: the method, over fifty items, and the shares |
| [`journeys/`](journeys/README.md) | The user journeys: each one's start, end, screens, acts, flows and components, generated from `model.toml`, and the screens no journey reaches |
| [`flows/`](flows/) | The flows crossing containers, a page each with its generated sequence diagram: the drill loop, starting a card run, solving a rung, recalling a template |
| [`api/`](api/README.md) | One origin, JSON writes, client error reports, the routes that wait, the server load budget, and a file per component: sign-in, the sitting, the submission and its run caps, the runner, the pick and the rest |
| [`cli/`](cli/README.md) | Generation as a command run off the server, and a file or folder per component: generation and its states, difficulty, the classifier, the eval set, the matcher, the seed and the calls |
| [`broker/`](broker/README.md) | Holding the container runtime's socket, and admitting one submission and one lab session at a time |
| [`sandbox/`](sandbox/README.md) | The container a run happens in, a child per case, gVisor, the model gateway, and generation's recordings |
| [`database/`](database/README.md) | The one Postgres store, the data-class table as an index of every record, the tables and the migrations, the schema graph of every table's foreign keys and owner, generated from the declared tables, and the seam rules: each hand-off between two features as a set of rows that should be empty |
| [`proxy/`](proxy/README.md) | Caddy, its certificates and why it serves no files |
| [`content-repo/`](content-repo/README.md) | Cards, the card graph, how a card and a subtopic share a technique, modules, questions, lessons, the lab's challenges |
| [`core-package/`](core-package/README.md) | The three layers of the shared core, the fixtures, every screen of the web app, and the knowledge module's rules |
| [`shared-editor/`](shared-editor/README.md) | The CodeMirror setup for editing Python that the web app imports |
| [`web-app/`](web-app/README.md) | App routes, the shared shell and layout, page behavior, and the design system |
