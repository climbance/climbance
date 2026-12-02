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

- **The next queue serves core reviews, then the frontier's new questions.**
  Over every active module, the modules take turns. A focus aimed at an
  optional topic or subtopic brings that scope into the next queue.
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
- **A filtered queue starts from a press on the module's groups.** The press
  names the module, the topic, the subtopic or one group, and the user adds
  the level, the kind and the due flag for that queue alone.
- **Starting a filtered queue moves no focus.** The focus aims the next
  queue, and one drill on a subtopic would otherwise retarget it.
- **A filtered queue's choices are stored nowhere.** Each narrows one queue,
  and a record of them would change at most starts. The web carries them in
  the queue's URL, which no other device reads.

## Exams

- **A level exam opens on the focus's module**, or the first active module
  in the published order. When every module is paused, the user chooses one.
  A certification focus also selects its level. Otherwise the exam opens on
  the selected module's highest level with unlocked questions, or its lowest
  level if none are unlocked.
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

## The focus

The user can aim the next queue at one module, one topic, one subtopic or one
certification.

- **The latest focus record stands**, across every device. A record naming no
  module clears the focus.
- **A relaxed focus serves the focus's reviews and the core's reviews
  first**, then the focus's new questions. A strict focus serves the
  focus's own reviews alone. If other reviews are due, **Review all due**
  opens the ordinary review queue and keeps the focus for Continue.
- **A focus degrades with the content.** An unknown module means no focus, an
  unknown topic keeps the module, and an unknown subtopic keeps the topic.
  A client degrades a stored focus as it reads it, once the content moved. A
  focus line naming content the store does not hold is refused at the sync,
  so no degraded focus is written to the log.
- **A certification focus covers its scope and every prerequisite group**, so
  the unmet prerequisites come first.

## Module status

- **A module is active or paused** according to the learner's latest
  status record. A paused module stays visible and can be resumed from
  its page.
- **A paused module leaves ordinary queues and exams.** Focus and explicit
  selection can still include it, according to the rules for each activity.
- **A legacy archive record reads as paused.** Answers and progress stay
  available. Sync accepts and returns the original record, and export
  preserves it. Resume writes a new active status.

## Module order

- **Knowledge lists released modules in this order:** AI Engineering,
  System Design, Algorithms and Python. Any other released modules follow
  in published order.
- **The order breaks ties between ready lessons and certification exams.**
  Queue rotation, review scheduling, focus and prerequisites keep their
  own rules.
- **Sync and export keep historical order records.** The learner's view
  uses the shared default for every account.
