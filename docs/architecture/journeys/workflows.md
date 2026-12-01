# Journey and workflow map

Each row names an operation with an outcome, an entry point, and the paths
that use it. The [journey index](README.md) describes the eleven journeys
in the architecture model. The links in the last column let a reader find
all the workflows for one journey or all the consumers of one workflow.

The map covers shipped and registered paths at the level of a learner act,
an authoring command family, or an operational outcome. The entry points
show that a path exists. Usage frequency needs separate evidence.

## Paths outside the journey index

The indexed journeys start in a client. Authoring and operations also start
from commands, scripts, and automation.

| Path | Actor and outcome | Evidence |
|---|---|---|
| Assisted solving | A web learner opens a separate assisted sitting, works with the assistant, and submits code for a verdict. | [Sitting view](../../../web/src/components/SittingView.tsx), [assistant API](../../../src/climb/api/assistant.py) |
| Module authoring | A person or agent writes, checks, and reviews a knowledge module before publication. | [Concept-author instructions](../../../.claude/skills/concept-author/SKILL.md), [solver instructions](../../../.claude/skills/solver/SKILL.md), [module CLI](../../../src/climb/cli/module.py) |
| Card authoring | A person or agent writes and checks a card before publication. | [Card-author instructions](../../../.claude/skills/card-author/SKILL.md), [card CLI](../../../src/climb/cli/card.py) |
| Corpus production | An author or operator produces and maintains verified practice content. | [CLI dispatch](../../../src/climb/cli/commands.py), [author review](author-review.md) |
| Evaluation | An author or operator measures generation, classifiers, diagnosis, and learning signals. | [CLI dispatch](../../../src/climb/cli/commands.py), [author figures](../../../src/climb/api/author.py) |
| Operations | A maintainer manages access, deploys clients and services, and maintains the store. | [Recipes](../../../justfile), [deployment](../concepts/deployment.md) |

## Learn and review

Web and phone share the study rules. The phone can apply those rules before
its answers reach the server.

| Workflow | Entry point and outcome | Journeys and other consumers |
|---|---|---|
| Load published knowledge | `GET /api/snapshot` loads questions, lessons, and module definitions. [Knowledge API](../../../src/climb/api/knowledge.py) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), [Cards and recall](cards-and-recall.md), [Exams and certification](exam-and-certification.md), [Phone offline](phone-offline.md) |
| Select the next study item | Continue, review, or a filtered queue combines due work, focus, limits, and prerequisites. [Queue rules](../core-package/knowledge/queues.md) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), [Phone offline](phone-offline.md) |
| Change study scope or availability | Focus controls, module pause or archive, and restore change which content a queue can offer. [Queue rules](../core-package/knowledge/queues.md) | [Knowledge queue](knowledge-queue.md), [Exams and certification](exam-and-certification.md), [Account](account.md), [Phone offline](phone-offline.md) |
| Set study limits | Settings and the exam set persistent limits. A queue raise changes today's allowance. [Queue rules](../core-package/knowledge/queues.md), [Exam planning](../../../packages/core/src/exam.ts) | [Knowledge queue](knowledge-queue.md), [Exams and certification](exam-and-certification.md), [Account](account.md), [Phone offline](phone-offline.md) |
| Save and apply custom module order | Up/down controls or a drag write an `order` record. The latest record orders lists and selects which ready lesson and certification appear first. [Ordering rules](../core-package/knowledge/queues.md), [Home logic](../../../packages/core/src/home.ts) | [Knowledge queue](knowledge-queue.md), [Sitting](sitting.md) (board), [Exams and certification](exam-and-certification.md), [Phone offline](phone-offline.md) |
| Place a learner in a topic | An offered or explicit placement records answers and opens the corresponding levels. [Placement logic](../../../packages/core/src/placed.ts) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md) |
| Measure baseline and delayed retention | Queue stops offer an initial and a later test. Answers and test records preserve the comparison. [Baseline logic](../../../packages/core/src/baseline.ts), [Delayed test logic](../../../packages/core/src/delayed.ts) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), Evaluation |
| Read and mark a lesson | A queue or lesson screen opens the lesson and records read or unread. [Lesson logic](../../../packages/core/src/lessons.ts) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), [Cards and recall](cards-and-recall.md), [Phone offline](phone-offline.md) |
| Grade a study answer and update review state | A submitted reply is graded by its question type. The client records the answer and recalculates what is due. [Answer grading](../../../packages/core/src/answer.ts), [Knowledge schedule](../core-package/knowledge/README.md) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), [Exams and certification](exam-and-certification.md), [Phone offline](phone-offline.md) |
| Take a level or certification exam | The exam entry builds a question set and scores it. A certification exam can record an earned level. [Exam planning](../../../packages/core/src/exam.ts) | [Exams and certification](exam-and-certification.md), [Knowledge queue](knowledge-queue.md) (ready exam offer) |
| Derive knowledge progress and forecast | Home, module, and certification views replay attempts and project future reviews or readiness. [Home logic](../../../packages/core/src/home.ts), [Forecast](../../../packages/core/src/forecast.ts), [Certification view](../../../packages/core/src/certview.ts) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), [Exams and certification](exam-and-certification.md), [Phone offline](phone-offline.md) |
| Persist and reconcile study records | The local store retains pending writes. `POST /api/sync` accepts lines and returns changes since the device's cursor. [Sync](../api/knowledge-sync.md) | [First run](first-run.md), [Knowledge queue](knowledge-queue.md), [Exams and certification](exam-and-certification.md), [Phone offline](phone-offline.md), [Account](account.md) |

## Practise and solve

The grading paths share execution infrastructure. Each path controls which
cases and results the learner can see.

| Workflow | Entry point and outcome | Journeys and other consumers |
|---|---|---|
| Browse and pick an algorithm problem | The board, technique view, list, and pick endpoints offer a problem from the corpus. [API reads](../../../src/climb/api/reads.py), [Picking](../api/pick.md) | [Sitting](sitting.md), [Failure and next pick](failure-diagnosed.md), [Cards and recall](cards-and-recall.md), Assisted solving |
| Open a statement and recover editor work | The problem, statement, and carry reads give the editor its context. The clients keep unsent edits, and ordinary practice can restore a previous solve. [Sitting journey](sitting.md), [Cold sitting](cold-sitting.md), [Sitting view](../../../web/src/components/SittingView.tsx) | [Sitting](sitting.md), [Cards and recall](cards-and-recall.md), [Cold sitting](cold-sitting.md), Assisted solving |
| Run a practice clock | Sitting start, pause, resume, and end update timed practice. App visibility can cause a pause. [Practice clock](../api/sitting.md) | [Sitting](sitting.md), [Cards and recall](cards-and-recall.md), Assisted solving |
| Run a cold sitting | The cold entry draws an unseen problem, runs a deadline, and controls which details become visible after the sitting. [Cold sitting](cold-sitting.md) | [Cold sitting](cold-sitting.md) |
| Grade an algorithm submission | Practice and cold submission endpoints share judging and attempt recording. The cold endpoint restricts the returned case details. [Submission](../api/submission.md), [Cold sitting](cold-sitting.md) | [Sitting](sitting.md), [Failure and next pick](failure-diagnosed.md), [Cards and recall](cards-and-recall.md), [Cold sitting](cold-sitting.md), Assisted solving |
| Record a technique claim and failure label | The post-attempt prompts let learners describe their technique and the cause of failure. [Claims](../api/attempt-claims.md), [Labels](../api/self-labels.md) | [Sitting](sitting.md), [Failure and next pick](failure-diagnosed.md), [Cards and recall](cards-and-recall.md), [Cold sitting](cold-sitting.md), Evaluation |
| Diagnose a failure and select the next rep | Stored attempts, labels, and measured diagnoses update mastery and guide the next pick. [Failure and next pick](failure-diagnosed.md), [Picking](../api/pick.md) | [Failure and next pick](failure-diagnosed.md), [Sitting](sitting.md), [Cards and recall](cards-and-recall.md) |
| Start and advance a card run | The card's start entry creates a run and selects probes. Attempts and recall advance the ladder and can graduate the card. [Card runs](../api/card-runs.md), [Card states](../api/card-states.md) | [Cards and recall](cards-and-recall.md), [Failure and next pick](failure-diagnosed.md) |
| Recall a template | The recall prompt and its hints guide a recall attempt. The engine runs the typed form and records a review. [Recall](../api/recall.md) | [Cards and recall](cards-and-recall.md), [Failure and next pick](failure-diagnosed.md) |
| Judge a solution or fill a key line | The next-item and submission routes draw and score the short exercises. [Short exercises](../api/short-exercises.md) | [Cards and recall](cards-and-recall.md), [Author review](author-review.md) (item supply and activity) |
| Measure and project a contest rating | Rating uses completed cold sittings. Projection uses practice evidence and can appear before the first cold sitting ends. [Rating](../api/rating.md), [Projection](../api/projection.md) | [Cold sitting](cold-sitting.md), Evaluation |
| Report a problem and decide whether to keep it | A problem report reaches the author inbox. `climb problem --keep` or `--retire` records the decision. [Retirement requests](../api/retirement-requests.md), [Problem CLI](../../../src/climb/cli/problem.py) | [Sitting](sitting.md), [Author review](author-review.md), Corpus production |
| Ask the in-editor assistant and record suggestion use | Assistant turns return suggestions. The editor can insert code, and the engine derives the suggestion's fate from recorded events and submissions. [Assistant API](../../../src/climb/api/assistant.py) | Assisted solving |
| Run custom cases in an assisted sitting | The assisted editor sends code and custom inputs to the execution service and displays the result. [Assistant API](../../../src/climb/api/assistant.py) | Assisted solving |
| Open and grade an AI task | AI task routes open a sitting, grade the component on hidden data, accept a decision where offered, and reveal slice or reference results. [AI sitting](../api/ai-sitting.md) | [AI task](ai-task-sitting.md), Evaluation (task grading) |
| Execute untrusted learner code | The runner and broker execute a submission under the sandbox limits. [Runner](../api/runner.md) | [Sitting](sitting.md), [Failure and next pick](failure-diagnosed.md), [Cards and recall](cards-and-recall.md), [Cold sitting](cold-sitting.md), [AI task](ai-task-sitting.md), Assisted solving |

## Account and support

The web session and phone token identify the same account and its records.

| Workflow | Entry point and outcome | Journeys and other consumers |
|---|---|---|
| Admit a user and establish a session | Provider callback checks admission. The web receives a session and the phone exchanges a one-time code for its token. [Sign-in](../api/sign-in.md), [App tokens](../api/app-tokens.md) | [First run](first-run.md), [Account](account.md), [Phone offline](phone-offline.md) (sign in again), [Author review](author-review.md), Operations |
| List and revoke sessions | Sign-out and device controls revoke a cookie session or app token. The phone warns about pending writes when signing out. [Account API](../../../src/climb/api/account.py), [Account journey](account.md) | [Account](account.md), [Phone offline](phone-offline.md) |
| Set client preferences | Settings apply appearance, device name, or local reminder timing where the client offers them. [Account journey](account.md), [Native reminders](../../../native/src/lib/notify.ts) | [Account](account.md) |
| Send feedback and surface client or runner faults | Feedback, client reporting, and runtime fault recording feed the author's inbox. [Feedback](../api/feedback.md), [Run faults](../api/run-faults.md) | [Account](account.md), [Author review](author-review.md), [Sitting](sitting.md), [Cold sitting](cold-sitting.md), Assisted solving, Operations |
| Export a user's record | Settings or `climb log export` assembles the account's stored activity into a file. [Account API](../../../src/climb/api/account.py), [Log CLI](../../../src/climb/cli/user_log.py) | [Account](account.md), Operations |
| Erase records or delete an account | Confirmed deletion and the log commands remove records or the account. The CLI also prunes eligible inactive accounts. [Account API](../../../src/climb/api/account.py), [Log CLI](../../../src/climb/cli/user_log.py) | [Account](account.md), Operations |

## Author and publish content

Authoring checks run on source files. Publication and corpus commands write
the records that learner screens read.

| Workflow | Entry point and outcome | Journeys and other consumers |
|---|---|---|
| Review outstanding work and content | The author inbox and content pages expose open work, questions, lessons, cards, and problems. [Author area](../web-app/pages/author/README.md) | [Author review](author-review.md), Corpus production |
| Read product, generation, and spend figures | Author figure pages read stored activity, generation outcomes, and model usage. [Author API](../../../src/climb/api/author.py) | [Author review](author-review.md), Evaluation, Operations |
| Check and review authored modules | `climb module check`, `status`, and `reverify`, `climb library refresh`, and the documented solver scripts check structure, answers, claims, or sources. [Module CLI](../../../src/climb/cli/module.py), [Concept-author instructions](../../../.claude/skills/concept-author/SKILL.md), [Solver instructions](../../../.claude/skills/solver/SKILL.md) | Module authoring, [Author review](author-review.md), Evaluation, knowledge publication |
| Check authored cards | `climb card check` validates the card graph and exercises template cases and mutants. [Card CLI](../../../src/climb/cli/card.py), [Card-author instructions](../../../.claude/skills/card-author/SKILL.md) | Card authoring, card publication |
| Publish or retire a knowledge module | `just seed-module` checks and seeds a module. `climb module retire` withdraws it from service. [Recipes](../../../justfile), [Module CLI](../../../src/climb/cli/module.py) | Module authoring, [Author review](author-review.md), knowledge snapshot |
| Publish cards | `climb seed cards` loads authored cards and templates into the store. [Seed](../cli/seed.md) | Card authoring, [Author review](author-review.md), [Cards and recall](cards-and-recall.md), Corpus production |
| Generate and land algorithm problems | `climb generate` drafts, verifies, and lands problems. Resume and draft controls continue or close an existing writing. [Generation](../cli/generation/README.md) | [Author review](author-review.md), Corpus production, algorithm problem selection |
| Attribute techniques to attempts and solutions | `climb claim attempts` and `climb claim solutions` write human or machine claims for later reads and evaluation. [Classifier](../cli/classifier.md), [CLI dispatch](../../../src/climb/cli/commands.py) | [Author review](author-review.md), Evaluation, next-pick and mastery reads |
| Match solutions to card templates | `climb match` or `climb match --by-hand` records which solution exercises each form. [Matcher](../cli/matcher.md) | [Author review](author-review.md), [Cards and recall](cards-and-recall.md), Corpus production |
| Build short exercise items | `climb judge build` and `climb fill build` prepare served items from templates. [Exercise items](../cli/exercise-items.md) | [Author review](author-review.md), [Cards and recall](cards-and-recall.md), Corpus production |
| Rate and retime algorithm problems | `climb difficulty`, `climb problem --rate`, and `climb retime` maintain difficulty or trusted timing evidence. [Difficulty](../cli/difficulty/README.md), [CLI dispatch](../../../src/climb/cli/commands.py) | [Author review](author-review.md), [Cold sitting](cold-sitting.md), Corpus production, Evaluation |
| Generate and qualify AI tasks | `climb ai-task generate`, `grade`, `measure`, and `plant` produce or check tasks, reference and baseline results, decisions, and variants. [AI task CLI](../../../src/climb/cli/ai_task.py), [AI task generation](../cli/ai-task-generation/README.md) | [AI task](ai-task-sitting.md), Corpus production, Evaluation |
| Copy corpus records between stores | `climb copy-corpus` publishes missing problems and their associated records to another store. [CLI dispatch](../../../src/climb/cli/commands.py), [Recipes](../../../justfile) | Corpus production, Operations |

## Evaluate and operate

Some commands read current or historical records to measure the system.
Operational workflows support the deployed service and installed clients.

| Workflow | Entry point and outcome | Journeys and other consumers |
|---|---|---|
| Score classifiers and measure their influence | `climb score` and `climb movement` compare claims against the eval set or measure how the claims change the board. [Eval set](../cli/eval-set.md), [CLI dispatch](../../../src/climb/cli/commands.py) | Evaluation, [Author review](author-review.md) |
| Evaluate or run diagnosis | `climb diagnose` scores diagnosis or applies it to stored attempts. [Diagnoser](../cli/diagnoser.md) | Evaluation, [Author review](author-review.md), [Failure and next pick](failure-diagnosed.md) |
| Audit generated solutions and verdicts | `climb generate --replay` revisits generation call sites. `climb spot draw` and `read` sample and score verdicts for review. [Generation replay](../cli/generation/replay.md), [CLI dispatch](../../../src/climb/cli/commands.py) | Evaluation, Corpus production |
| Dispatch and record model calls | Generation, evaluation, and assistance send calls through configured transports and keep call records for review. [Model calls](../cli/calls.md), [Assistant API](../../../src/climb/api/assistant.py) | Assisted solving, Module authoring (reverification), Corpus production, Evaluation, [Author review](author-review.md) |
| Read practice evidence from the CLI | `climb board` shows progress. `climb chance-loss` checks predicted solve chances against cold outcomes. [CLI dispatch](../../../src/climb/cli/commands.py) | Evaluation, Operations |
| Manage invitations | `climb invite add`, `remove`, and `list` maintain who can sign in and with which role. [CLI dispatch](../../../src/climb/cli/commands.py), [Sign-in](../api/sign-in.md) | Operations, [First run](first-run.md), [Author review](author-review.md) |
| Check consistency and migrate the store | `climb seams` reports broken hand-offs. Alembic recipes apply schema changes. [Seam checks](../cli/seam-checks.md), [Recipes](../../../justfile) | Operations, Corpus production |
| Build, check, and deploy the service | CI checks code, builds images, and can deploy the main branch. Scheduled audit checks dependencies. [CI](../../../.github/workflows/ci.yml), [Audit](../../../.github/workflows/audit.yml), [Deployment](../concepts/deployment.md) | Operations, all hosted journeys |
| Build and distribute the native app | The native recipes build editor assets and release binaries. [Native recipes](../../../justfile) | Operations, all phone journeys |
| Keep recoverable database copies | Scheduled database dumps are copied off the deployed server. [Deployment](../concepts/deployment.md) | Operations, all journeys that depend on stored records |

## Using the map for a removal

Trace the workflow from its entry point to the state it writes or reads.
Check the other consumers in the row and any downstream readers of that
state. Count only the code that can go after the remaining consumers and
installed clients have been accounted for.
