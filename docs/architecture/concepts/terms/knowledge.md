# Knowledge terms

Words this project gives its own meaning for the knowledge modules, their
questions and their queues. Every file in `docs/architecture/` uses them
without redefining them.

## Modules and topics

- **Module**: one subject of declarative knowledge, such as Python or system
  design. A module holds topics, and a topic holds subtopics.
- **Core topic**: a topic the learner is expected to finish. A topic is core
  by default.
- **Optional topic**: a topic the learner chooses by starting a filtered queue
  on the topic or one of its subtopics. Its author sets `optional = true`.
- **Mapped**: a subtopic the module's course lists while no level of it holds
  a question. It reads Not yet open, offers no press, and counts toward
  nothing.

## Questions and lessons

- **Level**: how deep a question goes, one of four: 0 Foundation, 1 Associate,
  2 Professional and 3 Expert. A problem's difficulty is a different field.
- **Group**: one subtopic at one level, the unit gating and coverage count.
- **Question**: one fact asked about, in one of three formats: `choice`,
  `short` or `open`.
- **Open question**: a question the user answers in their own head, then
  grades by ticking the points of its key they recalled.
- **Concept**: one claim about a module's subject, with its source, its
  witness and the wrong beliefs about it. A lesson section teaches it and a
  question tests it. `docs/authoring/concepts.md` gives the record.
- **Witness**: code whose output shows a concept's claim holds, run on every
  supported build by the module check.
- **Key**: the two to six points an open question's answer has to contain.
- **Trap**: a known wrong claim, listed on an open question.
- **Lesson**: a short text teaching one or more groups, read before their new
  questions.
- **Pretest**: how many of a lesson's questions a user may meet before reading
  the lesson.

## Design witnesses

- **Witness core**: the discrete-event simulator in the engine a trade-off
  claim's designs are built with and run on. `../design-witness.md` gives it.
- **Design witness**: a trade-off claim's code, which builds each design with
  the witness core and prints the verdict of `decide`. `design_witness` on
  the concept.
- **Premise**: one named number a design witness is run on, such as the load
  or a pool's worker count. The acceptance rule moves each one by 20%.

## Answers and their states

- **Answer**: one reply to a question, by one user. Distinct from an attempt,
  which is a user's solution to a problem.
- **Question state**: unseen, weak, due, learning or retained, replayed from
  the user's answers on every read.
- **Retained**: the question state once FSRS stability reaches 21 days.
  Distinct from mastery, which is per technique.
- **Servable**: a question a queue may serve now: unseen, or past its due
  time.
- **Gating**: the rule opening a group's new questions once the lower levels
  and the prerequisite subtopics are done.
- **Frontier**: the open groups that are not done, where new questions come
  from.

## Queues and tests

- **Queue**: a sequence of questions picked one at a time from what is servable:
  the next queue, the review queue or the filtered queue.
- **Filtered queue**: the queue serving questions the user chose by topic,
  subtopic, level or kind, locked or not.
- **Stint**: the record of one queue or one exam, stored when it stops.
- **Level exam** (exam): a fixed sample of one module's questions at one level,
  scored at its end. The learner's pages call it a test. The records and the
  code keep the word exam.
- **Skip**: a test's question passed over with no reply. It is stored as a
  wrong answer, and a question left unanswered when a test ends is not.
- **Baseline test**: a sample of a topic's questions, asked before its first
  lesson, whose answers the schedule ignores. Distinct from a lesson's pretest.
- **Delayed test**: the baseline test's questions asked again four weeks or
  more later. The difference in score is the learning gain.
- **Measure**: the test an answer was given in: `baseline` or `delayed`.
- **Module status**: active or paused, set by the user.

## Sync

- **Snapshot**: the whole content of every live module as one JSON document,
  at snapshot format 6, which the web app loads.
- **Sync line**: one knowledge record as a client writes it and the sync
  carries it, named by its kind and its `client_id`.
- **Outbox**: the knowledge records a client holds that the engine has not
  acknowledged, kept in the client's copy of the user's log.
