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
| The landing page | The board, or the AI Engineering home for a user the lab answers |
| The board | `/algorithms` |
| A technique's problems and cards | `/algorithms/techniques/:technique` |
| The problem listing | `/algorithms/problems` |
| A picked problem's record and statement | `/algorithms/problems/:problemSlug` |
| A sitting | `/algorithms/problems/:problemSlug` |
| The cards | `/algorithms/cards` |
| A card's trigger, brief and templates | `/algorithms/cards/:slug` |
| A card's ladder and probes | `/algorithms/cards/:slug` |
| The press starting a card's run | `/algorithms/cards/:slug` |
| A recall | `/algorithms/cards/:slug/recall/:template` |
| The knowledge home | `/knowledge` |
| A module | `/knowledge/:module` |
| A queue | `/knowledge/queue`, `/knowledge/:module/study` |
| A lesson a queue offers | a stop opening the lesson over the queue |
| A baseline test a queue offers | a stop, then the test's screen in the queue's place |
| A test's start | a dialog over `/knowledge/:module` |
| A test and its results | `/knowledge/:module/exam` |
| A subtopic | `/knowledge/:module/:sub` |
| A lesson | inline on its subtopic's page, where `/knowledge/:module/lessons/:lesson` redirects |
| The AI Engineering home | `/ai-engineering` |
| The lab | `/ai-engineering/lab`, `/ai-engineering/lab/:labId` |
| The settings | `/settings` |
| The login | `/login` |
| The privacy policy | `/privacy` |
| The terms of use | `/terms` |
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
| Pause or resume a module | the module page |
| Mark a lesson read or unread | the subtopic page, and a lesson over a queue |
| Open a subtopic naming a card's technique | the card page |
| Open a card a lesson's subtopic pairs with | the subtopic page |
| Open a subtopic a template cites | the card page, in the template's panel |
| Set the daily limit and the test size | the settings page |
| Choose a test's size | the test's start dialog |
| Type a `short` reply | the browser's keyboard |
| Read the sync's state, and sync now | the account menu and Retry sync during an outage |
| Install Climbance | the login page and Help in Settings |
| Sign out, naming unsent records | the account menu and the settings page |
| Ask for a problem's retirement | a dialog from under the statement |
| Send feedback | a dialog from the settings page and the error screen |
| Export the record as a file | the settings page, as a download |
| Delete the account, its name typed back | the settings page |
| Choose the colour scheme | the switch in the navigation |

## Web only

- **The author reads the author pages at a desk**, beside the terminal the
  commands that act on them run in.
