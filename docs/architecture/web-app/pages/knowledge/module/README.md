# A module

The page at `/knowledge/:module` and the phone's Module screen: a
module's groups and its map, the start sheet, the focus and the module's
status.

- **A module's page lists the released subtopics with Foundations progress.**
  The map shows the same subtopics and can include their released lessons.
- On the web, Topics and Graph view share the Cards view switch. The
  study panel shows progress and opens practice at module scope. It sits
  in the right column on desktop and below the title on narrow screens.
- A topic's menu offers focus and placement when a placement is available.
  A subtopic's name opens its detail page. Study opens its practice sheet.
  Pause and Resume change the module's availability for ordinary study.

## Core and optional topics

- **The page lists core topics first, followed by a collapsed Optional
  topics section.** Each section uses the needs graph order for listing
  and serving topics, with ties broken by `course.toml` order. The
  [module format](../../../../content-repo/modules.md) sets
  `optional = true` on optional topics and defaults to core.
- On the web, each topic is an expanded section. Jump to topic appears
  for five or more visible topic sections. It lists headings in page order
  and moves focus to the selected heading. Opening Optional topics adds
  its headings to this count.
- **Module progress counts Level 0 questions in core topics.** Optional topics
  show their own Foundations progress.
- **An optional topic can be studied by focusing on it or by starting a
  filtered queue.** Expand Optional topics to see those actions.
- **The same gates apply when focus serves an optional topic.** The module
  check requires each need of its subtopics to name a core subtopic.

## The start sheet

- **The start sheet has three scopes on both clients.** Choose practice for
  a subtopic, a topic or the whole module. Question kind and
  review status narrow the scope, and Start counts the matching work.
- **Each scope is the natural drill at its depth.** The sheet narrows a scope
  and never widens one, so a scope no press opens is a drill nobody can
  start.
- **The sheet opens with its defaults each time.** Starting a filtered
  queue leaves Focus as it was. The Focus controls on the module page
  change what Continue selects.
