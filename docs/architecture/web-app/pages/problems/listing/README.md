# The problem listing

The page at `/algorithms/problems`, and Algorithms → Problems on the phone:
every problem the corpus serves, filtered and read in pages.

The web page's right column shows the learner's progress across all served
problems. An unaided solve marks a problem solved. The panel counts the
remaining problems in two groups, attempted and unattempted. Filtering or
paging the list keeps the same totals.

## Filters

- **The listing filters by two things a problem carries: its techniques and its
  difficulty.** The tags it offers are the techniques the listing itself holds,
  and the difficulties are the three a problem can carry: easy, medium and
  hard. A question's level is a different field, as
  `../../../../content-repo/modules.md` gives.
- **A second pick inside one filter widens the list, and the two filters
  narrow each other.** A problem is shown where it carries any tag the user
  picked and sits at any difficulty they asked for. Two techniques ask for
  the problems of either, where a technique and a difficulty ask for the
  problems of both.
- **Each chip counts what pressing it would leave**, so the difficulties
  count what the tags left and the tags count what the difficulties left. A
  count over the whole corpus would offer a chip that returns nothing.
- **On the web, difficulty stays visible and Techniques opens a searchable
  checklist.** Each choice shows its count. Techniques keep their order as
  counts change. Selected techniques appear beside the filters as removable
  chips. The results heading offers a single action to clear all filters.
- **The URL carries the tags, the difficulties and the page**, as `?technique=`,
  `?difficulty=` and `?page=`. A filtered listing is then a link the user can
  keep, and the three are the page's whole state.
- **The phone's Problems tab reads the listing as the web's page does.** A
  row opens the phone's Problem screen, which reads the record and the
  statement. The filters live in the tab while it is open, since the phone
  has no URL to keep them in.

## Pages and rows

- **The listing reads as rows of picks: the problem, its techniques under
  it, and its difficulty at the row's right edge.** A reader browses the
  listing to pick one problem, and a row read as one pick needs no joining
  across columns, as `../../../areas.md` gives. The difficulty sits in a
  slot of one width on every row, so a reader scans the difficulties down
  one edge. A technique's page lists its problems in the same rows.
- **A status mark opens the row: a check once solved, a dot once
  attempted, and nothing before.** The counts are the mark's label. Written
  out, "never attempted" took a column as wide as the techniques.
- **A difficulty reads as a circle filled to its band**: an empty ring for
  easy, a half for medium and a disc for hard.

- **The listing is read in pages of twenty rows.** Fifty problems already scroll
  past several screens, and a reader picking one compares a handful at a time.
- **Picking either filter returns the listing to its first page.** The page the
  reader was on may hold nothing once the list is narrowed.
- **The engine answers one page of rows, with each filter's counts beside it.**
  The page sends its filters and its page, and `../../../../api/problems.md`
  gives how the engine reads them. A new answer replaces the page shown once it
  arrives, so a press does not blank the listing.
- **The listing names no retired problem, and the problem's own URL still
  answers.** A retired problem was never a fair test, so a reader picking one
  to sit is picking a problem the engine refuses to serve. The user's attempts
  on it stay in the log, and a link kept from before the retirement therefore
  opens a page rather than a 404.
