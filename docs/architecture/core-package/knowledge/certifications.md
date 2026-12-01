# Certifications and exams

A certification is one scope, a topic or a whole module, at one level. A user
earns it on coverage, retention, an exam and its prerequisites.

- **A certification is a scope at a level**: one topic, or the whole module.
  Every scope at every level is one. A module's certification file holds the
  defaults and the exceptions, never the list.
- **Certifications form a graph derived from the prerequisite graph**, never
  stored. A topic's level needs its level below and every topic its subtopics
  need. The module's level needs every core topic at that level. An
  optional topic's certification can be a prerequisite only for an
  optional topic's certification.
- **A certification is earned on four conditions**: its prerequisites are
  earned, every subtopic's group is covered, enough questions are retained,
  and its exam was passed.
- **Coverage is the passed share of each group.** Retention is the share of
  the scope's questions at that level whose stability reaches a set number of
  days. A module certification counts only core topics for coverage,
  retention and its exam pool.
- **Retention holds at four fifths of the questions stable for 7 days**, by
  default. A module's certification file may set another share and another
  number of days under `retention`.
- **A certification lapses back to needing a refresh** when coverage or
  retention falls short after its exam. A lapsed certification still counts
  as earned for the ones that need it, so one lapse does not cascade.
- **A lapsed certification is earned again once coverage and retention hold
  again.** Its passed exam still stands, so no new exam is needed.
- **An exam is a fixed sample from a scope at one level**, with no feedback
  until the end. A level exam samples every open group at one level instead.
  Each exam answer is stored as an answer, and the exam as a stint.
- **A certification exam passes at four fifths of its sample, with every
  question answered.** The sample holds 30 questions by default. A module's
  certification file may set another size and another share under `exam`.
  An exam stopped before its last question is not passed.
- **A level exam's stint names no module and no topic.** No rule reads it,
  and the export carries it. A level exam earns no certification.
- **An exam is offered only once everything else in its certification
  holds.** A certification exam passed is stored as its own record.
