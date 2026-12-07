# The problem listing

The page at `/algorithms/problems`, and Algorithms → Problems on the phone:
every problem the corpus serves, filtered and read in pages.

The header's note reads "Practice outside a card. The technique shows after
you solve." The page has no side column and no heading over the list.

## Filters

- **The listing filters by four things: the title, the difficulty, the
  techniques and the user's status on the problem.** The search reads the
  title, case-blind, as typed. The difficulties are the three a problem can
  carry: easy, medium and hard. A question's level is a different field, as
  `../../../../content-repo/modules.md` gives. The statuses are not started,
  attempted and solved, and only an unaided solve counts as solved.
- **The filters read in two rows.** The first holds the search, the
  difficulty chips and the technique menu. The second holds the status chips
  and the switch "Show every technique". The rows wrap on a narrow screen.
- **A second pick inside one filter widens the list, and the filters narrow
  each other.** A problem is shown where it carries any technique picked, at
  any difficulty picked, in any status picked, with the search in its title.
- **Each chip counts what pressing it would leave**, so each filter's counts
  hold every other filter, the search included. A count over the whole corpus
  would offer a chip that returns nothing.
- **The technique menu is searchable and counted, and stays open while the
  user ticks several.** It names each technique by its display name, such as
  "Sliding window", from the vocabulary. Techniques keep their order as counts
  change, so no option moves under the pointer.
- **The URL carries every filter, the search, the switch and the page**, as
  `?q=`, `?difficulty=`, `?technique=`, `?status=`, `?all=1` and `?page=`. A
  problem opened from the listing carries that query as `?list=`, and its way
  back returns to the same list on the same page.
- **The search asks the engine once typing pauses.** Each pause replaces the
  URL rather than adding a step, so the browser's back button skips the
  letters typed.
- **The phone's Problems tab reads the listing as the web's page does.** A
  row opens the phone's Problem screen. The filters live in the tab while it
  is open, since the phone has no URL to keep them in, and the way back
  returns to the tab as it was.

## Above the list

- **A line above the list counts the filtered problems, as "N problems".**
  Beside the count, a ghost button "Clear the filters" shows while a filter
  is on. Clearing keeps the switch, which narrows nothing.
- **"Open a random problem" opens one problem of the filtered set, picked by
  the engine.** With no status picked it leaves solved problems out, since a
  reader asking for a problem to sit wants one not yet solved. The button
  hides when no problem can be picked.

## Pages and rows

- **The listing reads as rows of picks: the title, the user's record, and
  the difficulty at the row's right edge.** A reader browses the listing to
  pick one problem, and a row read as one pick needs no joining across
  columns, as `../../../areas.md` gives. The difficulty sits in a slot of one
  width on every row, so a reader scans the difficulties down one edge.
- **The record sits before the difficulty: a check in the passed colour once
  solved, "N attempts" once attempted, and nothing before.** At phone width
  the attempts read under the title, as every row's counts do.
- **A problem's techniques are hidden until the user solves it.** A solved
  row names them under the title, by display name. Naming the technique on
  an unsolved problem gives away the step the problem tests, as
  `../../../design-system.md` gives. The switch "Show every technique",
  off by default, names them on every row.
- **A difficulty reads as a circle filled to its band**: an empty ring for
  easy, a half for medium and a disc for hard.
- **The rows read attempted first, then not started, then solved.** An
  attempted problem is the one a reader most likely returns to, so the
  latest attempt reads first. Problems not started follow in a stable order,
  and solved ones close the list, the latest first.
- **The listing is read in pages of twenty-five rows.** Fifty problems already
  scroll past several screens, and a reader picking one compares a handful
  at a time.
- **Any filter or a new search returns the listing to its first page.** The
  page the reader was on may hold nothing once the list is narrowed.
- **The engine answers one page of rows, with each filter's counts beside
  it.** The page sends its filters and its page, and
  `../../../../api/problems.md` gives how the engine reads them. A new answer
  replaces the page shown once it arrives, so a press does not blank the
  listing.
- **An empty result reads "No problem matches these filters."**
- **The listing names no retired problem, and the problem's own URL still
  answers.** A retired problem was never a fair test, so a reader picking one
  to sit is picking a problem the engine refuses to serve. The user's attempts
  on it stay in the log, and a link kept from before the retirement therefore
  opens a page rather than a 404.
