# A module

The page at `/knowledge/modules/:module` and the phone's Module screen: a
module's groups and its map, the start sheet, the focus and the module's
status. `../../../README.md` `## The structure` gives what the page holds.

[`module.md`](module.md) and [`start-sheet.md`](start-sheet.md) draw the page's
screens at low fidelity.

- **A module's page lists the released subtopics with Foundations progress.**
  The map shows the same subtopics and can include their released lessons.
- **A topic's heading carries a Place press** while its placement has a
  question left to ask. The press starts a Foundations check on the exam's
  screen.
- **The module's page is one screen on both clients.** The two clients read
  the same numbers from `packages/core`, so the difference is the layout
  alone.
- **The module's page aims the focus and sets the module's status.** The focus
  is aimed at the module, a topic or a subtopic, by a press of its own. A
  written subtopic's row carries a Focus press of its own.
  Starting a queue from the sheet moves no focus, so one drill does not
  retarget Continue. The status is active, paused or archived. A status
  press asks before it archives, since an archived module leaves the home.

## Core and optional topics

- **The page lists core topics first, followed by a collapsed Optional
  topics section.** Each section uses the needs graph order for listing
  and serving topics, with ties broken by `course.toml` order. The
  [module format](../../../../content-repo/modules.md) sets
  `optional = true` on optional topics and defaults to core.
- **Module progress counts Level 0 questions in core topics.** Optional topics
  show their own Foundations progress.
- **An optional topic can be studied by focusing on it or by starting a
  filtered queue.** Expand Optional topics to see those actions.
- **The same gates apply when focus serves an optional topic.** The module
  check requires each need of its subtopics to name a core subtopic.

## The start sheet

- **The start sheet has three scopes on both clients.** Press a subtopic's
  name, Start beside a topic, or Start beside the module. Question kind and
  review status narrow the scope, and Start counts the matching work.
- **Each scope is the natural drill at its depth.** The sheet narrows a scope
  and never widens one, so a scope no press opens is a drill nobody can
  start.
- **The start sheet replaces a screen of choices.** A screen of its own drew
  the module's groups a second time, beside the module's page that draws them
  already.
- **The press that opens the sheet reads Start.** Practice names the board's
  section on the web, and one word naming two places would send a reader to
  the wrong one.
