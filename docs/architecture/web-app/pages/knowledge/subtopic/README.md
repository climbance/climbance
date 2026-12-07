# A subtopic

The page at `/knowledge/:module/:sub` and the phone's Subtopic screen: where a
subtopic's lessons are read, with its Foundations progress and related cards.

- The header holds the breadcrumb Fundamentals, the module and the topic, then
  the subtopic's title. It carries no note, since no subtopic has a
  description field.
- **The lessons' text reads on the page, in graph order.** Each lesson shows
  its title and reading time, its text, and Mark read at its end. Mark read
  stores the lesson mark, and the press becomes a neutral check and Read.
- A subtopic's one lesson named as the subtopic is shows no heading of its
  own, only its reading time, since the page's title already names it.
- A subtopic no lesson teaches reads "This subtopic has no lesson." in place
  of the lessons.
- **A link to a lesson lands here.** `/knowledge/:module/lessons/:lesson`
  redirects to the first listed subtopic the lesson teaches, at the lesson or
  at the section the link names. A lesson a queue offers still opens over the
  queue, as `../queue/README.md` gives, since leaving the queue's page would
  end it.
- Related cards follow the lessons, in the Cards catalogue's rows. The
  subtopic's technique codes determine which cards appear.

## The panel

- **The panel opens on the questions passed over the bar**, then Due for
  review when a question is due, then Study this subtopic.
- With two or more lessons the panel lists them, each with its read mark or
  its reading time. Each entry scrolls to its lesson.
- **Previous and Next subtopic step through the module in the module page's
  order**, across topics: core topics first, then optional ones.
- The panel sits in the right column on desktop. On a phone it reads after the
  title and before the lessons.
