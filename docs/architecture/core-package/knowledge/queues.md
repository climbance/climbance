# Queues

A queue picks each question at the moment it is needed, from what is servable
then. The user stops a queue at any time, and a queue ends when nothing is
left to serve.

## Order

- **A queue orders the questions it serves weak, due, unseen, learning,
  retained.** Ties break at random.
- **A question a baseline test or a placement asked is served as new after
  the rest of its group's new questions.** The schedule ignores the test's
  answer, so the question still reads as unseen. Served in random order,
  `bs-cube-floor` came back 41 seconds after the test in the rehearsal, a
  review of an answer just given.
- **A step due within 20 minutes is served early** when nothing else is
  servable, so a one-minute step does not end the queue.
- **A client counts such steps apart from the due reviews**, and marks a
  question served early. A due count of zero then never sits beside a queue
  that keeps serving questions.

## The daily limit

- **New questions are limited per day, and reviews never are.** The limit
  counts questions first answered today across every device, ten by default.
  The day starts at 04:00 local time, when almost every user is asleep.
- **The limit caps the next queue and the filtered queue.** A filtered queue
  for weak questions, or for weak and due ones, serves no new question.
- **Each device reads the day in its own time zone.** Midnight UTC falls in a
  US evening, the hours a user practises in. Two devices in different time
  zones disagree on today's new questions and raises for a few hours, and
  that is accepted. A user's time zone as a record of the log is deferred
  until a user practises across time zones.
- **The user can raise today's limit, five at a time**, from Home or inside the
  next and filtered queues. The raise ends when the day does, and the daily
  setting stands again the next day.
- **An empty Home or queue offers a raise when it would make work ready.**
  Home and the queue use the same eligibility check, including prerequisites.
- **The daily limit is a setting, and today's raise is a record of its
  own.** `## Settings` gives how a setting is stored. A limit kept per device
  would have the phone and the web offer different counts of new questions
  on the same day.
- **Today's raise is the sum of the raises given since the day began.** Two
  devices raising on one day then add up rather than overwrite each other.

## The three queues

- **The next queue serves core reviews, then each module's next up.**
  Active modules take turns supplying new material, a lesson or a new
  question, starting after the module served last. A module whose next up
  has nothing to serve in this run, its lesson already offered and its
  questions held back, gives its turn to the next module.
- **A topic whose baseline test waits for a later run gives no new question
  in this run.** One run offers one test, so the module gives its turn to
  the next one. The next run offers that test, so no module is held back for
  longer than a run.
- **The review queue serves weak and due core questions**, at every level,
  locked or not. It serves no new question.
- **The filtered queue serves chosen questions from one module**: by topic,
  subtopic, level, kind, weak alone, or weak and due alone. Locks do not
  apply. After the servable ones, it serves learning and retained questions
  it has not yet asked.
- **A filtered queue includes an optional topic only when its scope names
  that topic or one of its subtopics.**
- **Stopping a queue stores a stint**: the queue's mode, how many questions
  were answered, and the score.
- **Study starts a filtered queue at the chosen scope.** The module, topic
  and subtopic actions each open Foundations practice directly. The AI
  Engineering drills picker can also start a queue for one question kind.
- **A filtered queue's choices are stored nowhere.** Each narrows one queue,
  and a record of them would change at most starts. The web carries them in
  the queue's URL, which no other device reads.

## Exams

- **A Foundations practice exam samples the module that opened it.** Each
  released module offers an exam, including paused modules.
- **The practice exam uses Foundations (L0)**, the only released level.
- **The exam size is a setting**, as `## Settings` gives.

## Settings

- **A study setting is a name and a whole number**, and the latest record of
  each name stands across every device. A setting kept per device would
  have the phone and the web serve differently on the same day.
- **Two settings exist.** `new_per_day` is the daily limit on new
  questions, from 0 to 200, ten by default. `exam_size` counts the questions
  an exam samples, from 1 to 500, forty by default.
- **One table holds every setting.** A further setting that is a whole number
  adds a name and its range, and no table.
- **A setting outside its range is refused**, by the engine and by the
  database's own check. An exam sampling no question would be no exam.

## Module status

- **A module is active or paused** according to the learner's latest
  status record. A paused module stays visible and can be resumed from
  its page.
- **A paused module leaves ordinary queues and exams.** Explicit selection can
  still include it, according to the rules for each activity.
- **A legacy archive record reads as paused.** Answers and progress stay
  available. Sync accepts and returns the original record, and export
  preserves it. Resume writes a new active status.

## Module order

- **Knowledge lists released modules in this order:** AI Engineering,
  System Design, Algorithms and Python. Any other released modules follow
  in published order.
- **The order picks the module an exam defaults to: the first active
  module.** A queue's lessons follow its rotation between modules, and
  review scheduling and
  prerequisites keep their own rules.
- **Sync and export keep historical order records.** The learner's view
  uses the shared default for every account.
