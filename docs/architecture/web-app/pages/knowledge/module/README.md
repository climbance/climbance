# A module

The page at `/knowledge/:module` and the phone's Module screen: a
module's groups and its map, scoped study and the module's status.

- **A module's page lists the released subtopics with Foundations progress.**
  The map shows the same subtopics and can include their released lessons.
- On the web, Topics and Graph view share the Cards view switch. The
  study panel shows progress and opens practice at module scope. It sits
  in the right column on desktop and below the title on narrow screens.
- Foundations topics offer direct study. Placement is hidden in this release.
  A subtopic's name opens its detail page. Study opens its first question.
  The Include in daily study switch sits below the study panel. Turning it
  off pauses the module in the daily queue and keeps its progress.

## Core and optional topics

- **The page lists core topics first, followed by a collapsed Optional
  topics section.** Each section uses the needs graph order for listing
  and serving topics, with ties broken by `course.toml` order. The
  [module format](../../../../content-repo/modules.md) sets
  `optional = true` on optional topics and defaults to core.
- The Topics heading counts all released topics, including optional ones.
- On the web, each topic is an expanded section. Jump to topic appears
  for five or more visible topic sections. It lists headings in page order
  and moves focus to the selected heading. Opening Optional topics adds
  its headings to this count.
- **Module progress counts Level 0 questions in core topics.** Optional topics
  show their own Foundations progress.
- Expand Optional topics to start practice on a topic or subtopic.

## Study

- **Study module starts practice across the module.** Study topic beside a
  heading starts practice within that topic. Each subtopic row has a Study
  action beside its detail link. The map offers Study for a selected subtopic.
- Take exam opens the module's Foundations exam. Under the progress bar,
  Certifications opens the module's certification list. When exams are
  ready, the link shows their count. A single ready exam links directly
  to its certification conditions.
- **The session heading names the selected module, topic or subtopic.** When
  today's new-question limit is the only reason the queue is empty, the
  learner can add five new questions for today and continue in the same scope.
- **An empty session offers Back to module.** If no questions are ready in
  that scope, the session explains this before the learner returns.
