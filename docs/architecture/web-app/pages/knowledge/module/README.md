# A module

The page at `/knowledge/:module`: a module's groups and its map, scoped study
and the module's status.

- **A module's page lists the released subtopics with Foundations progress.**
  The map shows the same subtopics and can include their released lessons.
- The header holds the breadcrumb, the title, and the Topics and Graph view
  switch the Cards page uses. The module's summary is the note under the
  title, and a module with no summary has no note.
- **The view switch sits beside the title at desktop width, and under the
  header on a narrower screen.** A long summary would otherwise wrap the
  switch onto a line of its own.
- The study panel sits in the right column on desktop and below the title on
  narrow screens.
- The sidebar marks the module on its own page and on every page under it,
  by the longest path prefix.

## Core and optional topics

- **The page lists core topics first, followed by a collapsed Optional
  topics section.** Each section uses the needs graph order for listing
  and serving topics, with ties broken by `course.toml` order. The
  [module format](../../../../content-repo/modules.md) sets
  `optional = true` on optional topics and defaults to core.
- Each topic is a section. Its heading wraps, and its passed share and Study
  this topic stay at the top right. On a phone they read on a line under the
  heading.
- Jump to topic appears for five or more visible topic sections. It lists
  headings in page order and moves focus to the selected heading. Opening
  Optional topics adds its headings to this count.
- **Module progress counts Level 0 questions in core topics.** Optional topics
  show their own Foundations progress.

## Subtopic rows

- **A subtopic reads as the shared two-line row the card list uses.** The
  whole row opens the subtopic's page.
- Line 1 holds the title and the passed share. The tag next marks the
  subtopic `Board.nextUp` names, where Continue starts the module's new
  questions. The passed check, in the passed verdict colour, shows only once
  every question passed.
- Line 2 names the lessons: Lesson read, Lesson to read with its minutes, or
  how many of two or more are read. Two unread lessons read "2 lessons to read",
  since no row shows a zero count. A subtopic no lesson teaches reads
  Questions only.
- The count due shows on line 2's right only when a question is due.

## The panel

- **The panel opens on the questions passed over the bar.** Due for review
  follows when a question is due, then Next with the subtopic Continue starts
  in.
- Study this module and Take a test follow, with a line on how the two differ.
  Under a rule, Include in daily study has the small switch and a line on
  what it does. The label stays on one line beside the switch.
- **Study this module starts the filtered queue across the module.** Study
  this topic starts it within the topic, and the subtopic's page within the
  subtopic. The filtered queue ignores gating and lesson holds, so every press
  starts.
- Take a test opens the test's start dialog, as `../test/README.md` gives: a
  set of questions sampled once, scored at the end, with no answer shown
  before it.
- Include in daily study, switched off, pauses the module: Continue serves
  none of its questions and the overview's counts leave it out. Its progress
  stays.

## Study

- **The session heading names the selected module, topic or subtopic.** When
  today's new-question limit is the only reason the queue is empty, the
  learner can add five new questions for today and continue in the same scope.
- **An empty session offers Back to module.** If no questions are ready in
  that scope, the session explains this before the learner returns.
