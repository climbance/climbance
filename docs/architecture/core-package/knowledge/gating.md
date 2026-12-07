# Gating

New questions open as earlier ones are passed. A question already seen is
reviewed whatever gates it.

- **Levels open in order within a subtopic.** A level opens when every lower
  level of the same subtopic is done or holds no questions. Level 0 is always
  open.
- **A module may carry a prerequisite graph between subtopics.** An edge from
  one subtopic to another, at an offset, opens the first subtopic's level only
  once the second subtopic is done up to that level plus the offset. Levels
  above a configured bound match at the bound.
- **A placed group counts as done.** A placement passing a level places that
  group and every lower group of its subtopic, as `placement.md` gives. Every
  rule below reads a placed group as done.
- **A level holding no questions gates nothing through the graph either.** A
  prerequisite subtopic's level counts as done when it holds no question. So
  a mapped subtopic never locks a subtopic that needs it.
- **A gate restricts new questions alone.** Every review reaches a seen
  question in a locked group, so a reordered graph never hides a fact the
  user already met.
- **The graph is content, and an unlock is never stored.** Each unlock is
  derived from the answers and the current graph, so editing the graph needs
  no migration and loses no progress.
- **The frontier is the open core groups that are not done**, ordered by
  the length of the prerequisite chain below each subtopic, then by listing
  order.
- **A module's next up is the first open, not-done group with an unseen
  question**, in frontier order, with the lesson holding one of its questions
  back where one does. A group stays open until enough of it is passed, so a
  group whose questions are all seen is passed over.
- **Continue introduces each module's new material from its next up.** It
  offers the named lesson first, then the group's questions no lesson holds.
  `Board.nextUp` reads both, so Continue and the module page point at one
  place, and `nextup.test.ts` holds them to it. Next up once passed over a
  group a lesson held back, and named a later subtopic while Continue
  offered the lesson.
- **The frontier leaves out a group a lesson holds back whole.** The count of
  other open groups beside next up reads the frontier.
- **A graph that fails its own check opens everything.** A cycle or an
  unknown slug would otherwise lock questions nobody can unlock.
