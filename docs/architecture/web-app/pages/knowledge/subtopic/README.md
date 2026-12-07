# A subtopic

The page at `/knowledge/:module/:sub`: where a subtopic's lessons are read,
with its Foundations progress and related cards.

- The header holds the breadcrumb Fundamentals, the module and the topic, then
  the subtopic's title. It carries no note, since no subtopic has a
  description field.
- **The lessons' text reads on the page, in graph order.** Each lesson shows
  its title and reading time, its text, and Mark read at its end. Mark read
  stores the lesson mark, and the press becomes a neutral check and Read.
- **A read lesson offers Mark unread beside Read**, a quiet text button that
  stores the lesson unmarked. Read marks order the queue, so a mark pressed
  by mistake has to be undone where it was made.
- The read mark and Mark read stand a stack spacing further below the text.
  A rule and the section spacing separate one lesson from the next.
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
  review when a question is due, then Study this subtopic. Study this
  subtopic is the size of the module page's Study this module.
- With two or more lessons the panel lists them, each with its read mark or
  its reading time. Each entry scrolls to its lesson.
- **Previous and Next subtopic step through the module in the module page's
  order**, across topics: core topics first, then optional ones.
- The panel sits in the right column on desktop. On a phone it reads after the
  title and before the lessons, and holds the progress, the button and the
  lesson list.
- On a phone, Previous and Next subtopic read at the end of the page, after
  the lessons and the cards. A learner reaches for the next subtopic once the
  lessons are read.
