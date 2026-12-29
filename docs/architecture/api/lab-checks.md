# Lab checks

How the API runs a challenge's [cases](../content-repo/challenge-cases.md)
through the system of a [lab](lab.md), and what it records of each check.

## The routes

| Route under `/api/labs/{id}` | Answers |
|---|---|
| `POST /checks` | The check as it starts |
| `GET /checks/latest` | The lab's latest check, running or ended, or null |
| `POST /checks/{check}/cancel` | The check once it has ended |
| `POST /checks/{check}/fast-forward` | The check as it is, the simulated waiting of all its cases over |

- **A start names what the page shows, as a [send](lab-requests.md#the-routes)
  does.** A lab that differs refuses the check with a 409, and a repeated
  `client_id` answers the check it started.
- **A lab without cases refuses a check with a 422**: the open lab, and a draft
  whose cases are not written yet.
- **A challenge whose inputs were renamed since refuses its older labs.** A lab
  keeps the inputs it was created with, and the cases name the new ones.
- **The stream of changes tells the check as an event named `check`.** The
  latest request stays the unnamed event, so a page built before the check
  still reads the stream. Each event is sent when what it holds changed.
- **An ended check says whether the lab's system has changed since**, as
  `outdated`. The API compares what a request runs with the check's revision on
  each read, so an edit undone makes the verdict current again.
- **A check says whether the lab is finished**, as `finished`: this check or an
  earlier one passed. The list of a user's labs says the same of each lab.
- **An ended check gives the start of each case's inputs**, as `asked`, for the
  inputs that differ between its cases. A running check leaves them out, since
  the stream sends it after every case.
- **The lab's scenario says whether it can be checked**, as `has_cases`.

## Running the cases

- **Each case is an ordinary [request](lab-requests.md), one after another.**
  The clock, the sandbox and the [credits](lab-models.md#the-credits) treat it
  as they treat any request.
- **Every case runs on the system as it was when the check started.** One
  verdict then describes one system.
- **The inputs typed in the lab stay as they are.** A case's inputs are recorded
  on its request alone.
- **The lab refuses any other request until the check ends**, also between two
  cases. The API holds this in memory, and an index allows one running check a
  lab in the database.
- **One fast-forward covers every case left.** The next check starts at normal
  speed.

## The verdict

- **A check passes with nine right cases, if the limit on the large model
  holds.** A model can answer differently on each run. A system that is right
  95% of the time passes 91% of such checks, and would pass 60% if all ten had
  to be right.
- **All ten cases run, also once the check can no longer pass.** The report
  counts the cases that missed each requirement.
- **A case is wrong when its request fails, or when no answer arrives.**
  `failure` tells the two apart, and names an answer too long to be kept whole.
- **The limit on the large model counts the cases that called it**, also those
  whose call failed. The limit is exact, since the calls follow from the code.

## A check without a verdict

| `stopped` | The check ends |
|---|---|
| `provider` | After the case whose call the provider failed, unless its answer is right |
| `credits`, `no_models` | At the refused call, also where the code catches the error |
| `sandbox` | When no sandbox is free, or one is lost |
| `server` | At the next read, after the server stopped |
| `cancelled` | When the user cancels the check or its running request |
| `edited` | When an edit changes what a request runs |

- **These causes say nothing of the system, so the check gives no verdict.**
- **A call that failed for the system's own reason leaves the check running.**
  Examples are a prompt that is too long and a reply that does not match its
  class.
- **An edit ends the check when it changes the code, a connection or the answer
  of a part that runs.** A new name, a new place, a typed draft, a changed input
  and an idle function change nothing the check runs.

## The record

| Table | Holds |
|---|---|
| `lab_checks` | The revision, the state, the cause of no verdict, the requirements as they read then, and the limit on the large model |
| `lab_check_cases` | Each case's request, its expected answer, the requirements it missed, and whether it called the large model |

- **The expected answer is stored as it was.** An old report stays correct after
  the cases change, so the cases need no versions.
- **The time and the tokens are read from the case's request**, which holds them
  already.
- **An expected quote is stored as `{"quote_with": fact, "from": input}`**,
  since any short quote that holds the fact passes.
- **Why a wrong quote was wrong is stored too**, as `quotes`: it is too long,
  not exact, or without its fact. The rules can change after the check.
- **The page receives an expected answer for a wrong case alone.** The others
  would tell the learner what the next check expects. The account's export holds
  them all.
- **A finished challenge is read from its passed checks**, and stored nowhere
  else. A later edit, a failed check or a changed case leaves the passed check
  as it is.
- **Deleting a lab would delete that it was finished.** No route deletes one
  today. A change that adds one has to keep the completion.
- **A check is completed once**, as a request is. Its cases are append-only.
