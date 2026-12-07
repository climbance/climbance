# First run and the baseline test

A new user signs in, opens Knowledge, is offered a placement, takes a
topic's baseline test, and reads the first lesson. This page
follows the `first-run` journey in `../model.toml`. It starts at the login
page. It ends once the first lesson is read and its first questions are
answered.

`../api/sign-in.md` gives the rules of signing in, and
`../core-package/knowledge/README.md` names the files giving the rules of the
knowledge module. This page cites them rather than restating them. Each
component below is named by its id in `../model.toml`.

## Workflows

| Workflow area | Workflows this journey uses |
|---|---|
| [Learn and review](workflows.md#learn-and-review) | Load published knowledge<br>Select the next study item<br>Place a learner in a topic<br>Measure baseline and delayed retention<br>Read and mark a lesson<br>Grade a study answer and update review state<br>Derive knowledge progress<br>Persist and reconcile study records |
| [Account and support](workflows.md#account-and-support) | Admit a user and establish a session |

## 1. The login page

- **The login is `/login`.** The page names the app in one line and offers
  Continue with Google and Continue with GitHub.
  `../web-app/pages/login/README.md` gives the page.
- **The login page links the privacy policy and the terms of use**, and the
  three pages open without a session and carry no navigation.
- **Each press opens the provider's account chooser**, so a person holding two
  Google or GitHub accounts picks one. The engine stores no password.
- **The web app signs in through `sign-in`, which ends the provider flow in a
  session cookie.**

## 2. Signing up

- **Anyone may sign up.** The callback mints a user for a verified email no
  account holds, under a pace of 20 new users a day and a ceiling of 200
  users. `../api/sign-in.md` gives both limits under Sign-up.
- **An email another account already holds joins that account's user**, so
  one person reaches one log through Google or GitHub. The email counts only
  where the provider verified it.
- **A refused sign-in returns to the login page with a code**, and the page
  names the reason on a strip above the presses. Past either limit the strip
  reads "Today's places are taken. Try again on a later day." The pace counts
  the last 24 hours, so the strip names no calendar day. An account with no
  verified email is refused too.
- **A refused sign-in stores no user, no identity and no session.** The person
  may come back on a later day, since the engine keeps no waitlist and sends no
  email.

## 3. The app entrance

- **A signed-in learner lands on Algorithms Overview**, the board.
  `../web-app/pages/practice/board/README.md` gives the page.
- **The main navigation opens Knowledge.** This journey continues from Start
  on the Knowledge home.

## 4. The content reaches the device

- **`client-store` keeps a copy of the content and of the user's log on the
  device**, in IndexedDB. The copy is keyed to the signed-in user.
  `../core-package/knowledge/store.md` gives the copy.
- **`snapshot` serves the released Foundations material as one document.**
  A later launch revalidates it by its ETag. An unchanged snapshot answers
  304. `../api/snapshot.md` gives the format.
- **`knowledge-sync` returns the user's records since a cursor.** A new user's
  first sync carries no cursor and returns no record, since the log is empty.

## 5. The knowledge home

- **The home is `/knowledge`.** The home lists the released modules.
  `knowledge-queue.md` follows the home in full.
- **The home's one act reads Start while the knowledge log holds no answer
  and no lesson mark.** Start runs the same queue Continue runs.
- **A module's row opens its topics, lessons and Foundations progress.**
  `../core-package/knowledge/gating.md` gives the prerequisite rules.
- **Study starts a Foundations queue for the chosen module, topic or subtopic.**
  [Study on a module](../web-app/pages/knowledge/module/README.md#study)
- **A filtered queue offers no placement, no baseline test and no lesson.**
  Its first answer on a topic forfeits that topic's baseline test, as
  `../core-package/knowledge/baseline-tests.md` gives.

## 6. The placement

- **The queue offers a placement before the first new question of a module
  no answer and no stint names.** The placement covers that question's topic,
  as `../core-package/knowledge/placement.md` gives.
- **The placement opens as a stop naming the module beside the topic**, with
  Place me and Start from the beginning. Place me replaces the queue with the
  exam's screen.
- **`placement` asks each subtopic from its highest written level down**, and
  shows no feedback until the end. Each answer carries the measure
  `placement`, and the schedule ignores it.
- **Done returns to the queue**, and `gating` reads every placed group as
  done. The queue's next new question then comes from above the placed
  levels.
- **Start from the beginning stores a placement stint that answered
  nothing**, and the queue offers no placement on the module again.

## 7. The baseline test

- **The queue offers a topic's baseline test before the topic's first new
  question.** `queues` picks the question, and `baseline-tests` samples the
  test: two `choice` or `short` questions per subtopic, at most twenty.
  `../core-package/knowledge/baseline-tests.md` gives the sample.
- **The test opens as a stop naming the module beside the topic**, as
  `Algorithms · Procedures`. A press then replaces the queue with the exam's
  screen.
- **A queue run offers one baseline test.** Another topic's test waits for a
  later run, so a new user meets at most twenty test questions before any
  practice.
- **`answering` runs the test one question at a time, and shows no feedback
  until the end.** A shown key would teach the next question's answer.
- **The user may skip the test once.** The skip stores a baseline stint that
  answered nothing, and the topic then gets no delayed test.
- **Each test answer carries the measure `baseline`, and the schedule ignores
  it.** A question the test asked stays unseen, and the queues serve it last.

## 8. The first lesson and its questions

- **A taken test spends the pretest of every lesson teaching the topic.** The
  topic's next new question is then held back by its lesson, as
  `../content-repo/lessons.md` gives. A skipped test answered nothing, so it
  spends no pretest.
- **The queue offers the lesson as a stop, with Read and Later.** The stop
  names the lesson, its reading time and why it is offered.
- **Read opens the lesson over the running queue**, in a dialog. Mark read
  returns to the queue.
- **Mark read stores a lesson mark, and `queues` releases the lesson's held
  questions.** The next new question comes from the first frontier group,
  which `gating` reads.
- **Each answer goes into the outbox, and `client-store` sends it within ten
  seconds.** `knowledge-sync` stores each sync line. The journey ends here, and
  `knowledge-queue.md` follows every later queue.

## What each step stores, and what reads it

| Step | Stores | Read later by |
|---|---|---|
| A first sign-in | a user, an identity and a session | every later request; the signed-in devices; `climb log prune`, from the session's last use |
| A sign-in refused past a limit | nothing | the login page, through `?refused=` alone |
| The device's first sync | the copy of the snapshot and the empty log | every queue on the device, which picks from the copy |
| A placement answer | an answer measuring `placement` | `placement`, which reads the placed groups; `gating`, which reads them as done |
| The placement's end, or its skip | a placement stint | `placement`, so the queue offers the module no placement again |
| A test answer | an answer measuring `baseline` | `baseline-tests`, for the delayed test and the learning gain; the lessons' pretests |
| The test's stop, or its skip | a baseline stint | `baseline-tests`, so the topic's test is not offered again |
| Mark read | a lesson mark | `queues`, which releases the held questions; the subtopic’s lesson rows; the Foundations progress |
| A practice answer | an answer | `knowledge-schedule`, `gating` and `queues`, as `knowledge-queue.md` gives |

`level-exam.md` follows a practice exam.
