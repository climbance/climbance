# The web app's screens

Every screen the web app holds, in one inventory. A page's own file under
`../web-app/pages/` gives what the page offers.

- **Each row is one screen or one act**, with where it lives on the web.
- **A planned screen counts as held.** A screen a page file gives and the web
  does not serve yet is listed.
- **`tests/test_pages_inventory.py` holds the screens table to the code.**
  Each web route names its row there. A route added without its row fails the
  suite.
- **Every row sits in a user journey, or is listed apart.**
  `../journeys/README.md` gives the journeys, and the model-views check fails
  on a row in neither.

## Screens

| Screen | Web |
|---|---|
| The landing page | The board |
| The board | `/algorithms` |
| AI Engineering Overview | `/ai-engineering`, from a saved link alone |
| AI Engineering drills | `/ai-engineering/drills`, from a saved link alone |
| A technique's problems and cards | `/algorithms/techniques/:technique` |
| The problem listing | `/algorithms/problems` |
| A picked problem's record and statement | `/algorithms/problems/:problem_id` |
| A sitting | `/algorithms/problems/:problem_id` |
| The AI tasks | `/ai-engineering/tasks`, from a saved link alone |
| An AI task's sitting | `/ai-engineering/tasks/:task_id` |
| The cards | `/algorithms/cards` |
| A card's trigger, brief and templates | `/algorithms/cards/:slug` |
| A card's ladder and probes | `/algorithms/cards/:slug` |
| The press starting a card's run | `/algorithms/cards/:slug` |
| A recall | `/algorithms/cards/:slug/recall/:template` |
| Judging a solution | `/algorithms/drills/judge` |
| Filling a key line | `/algorithms/drills/fill` |
| The knowledge home | `/knowledge` |
| A module | `/knowledge/:module` |
| A queue | `/knowledge/queue`, `/knowledge/:module/study` |
| A lesson a queue offers | a stop opening the lesson over the queue |
| A topic's placement | `/knowledge/:module/exam?topic=:topic` |
| A placement a queue offers | a stop, then the exam's screen in the queue's place |
| A baseline test a queue offers | a stop, then the exam's screen in the queue's place |
| A level exam's choices | `/knowledge/:module/exam` |
| An exam and its results | `/knowledge/:module/exam` |
| A subtopic | `/knowledge/:module/:sub` |
| A lesson | inline on its subtopic's page, where `/knowledge/:module/lessons/:lesson` redirects |
| The settings | `/settings` |
| The signed-in devices | a dialog from the account menu |
| The login | `/login` |
| The privacy policy | `/privacy` |
| The terms of use | `/terms` |
| The deletion page | `/delete-account` |
| The author pages | `/author` and the pages under it |
| The error screen | in place of a page that threw |

## Acts

| Act | Web |
|---|---|
| Continue | the home |
| Raise today's limit | Continue and a queue |
| Start a filtered queue on a group | a module page cell |
| Start a filtered queue on a subtopic | the module page |
| Start a filtered queue on a topic or a module | the module page |
| Start a topic's placement | the module page |
| Pause or resume a module | the module page |
| Mark a lesson read or unread | the subtopic page, and a lesson over a queue |
| Open a subtopic naming a card's technique | the card page |
| Open a card a lesson's subtopic pairs with | the subtopic page |
| Open a subtopic a template cites | the card page, in the template's panel |
| Set the daily limit and the exam size | the settings page |
| Set the exam size on the exam page | the exam page |
| Call a solution correct, or tap its wrong line | the judging page and a queue's `judge` item |
| Type a `short` reply | the browser's keyboard |
| Type an estimate's number | the browser's keyboard |
| Read the sync's state, and sync now | Hidden at launch |
| Sign out, naming unsent records | the account menu and the settings page |
| Ask for a problem's retirement | a dialog from under the statement |
| Send feedback | a dialog from the settings page and the error screen |
| Revoke a signed-in device | the signed-in devices |
| Export the record as a file | the settings page, as a download |
| Delete the account, its name typed back | the settings page |
| Choose the colour scheme | the switch in the navigation |

## Web only

- **The deletion page is linked from outside the app.** A store listing
  requires a public page for deleting an account, and a signed-in user
  deletes the account in the settings.
- **The author reads the author pages at a desk**, beside the terminal the
  commands that act on them run in.
