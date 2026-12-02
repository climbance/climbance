# Every problem

A wireframe of the page `README.md` specifies, drawn at low fidelity.
`../../../README.md` gives how a wireframe is read.

```
+- /algorithms/problems -----------------------------------------------------------+
| Climbance    AI Engineering  [ Algorithms ]  Knowledge                   ☀  ≡    |
+----------------------------------------------------------------------------------+
| Overview   Techniques   [ Problems ]   Cards                                     |
+----------------------------------------------------------------------------------+
| Problems                                                                         |
| Filter the problem list by difficulty or technique.                              |
|                                                                                  |
| Cold problem                                                   [ Start cold ]    |
| An unseen problem, 60 minutes. It measures your rating.                          |
| Rating 972 ± 280, from 2 sittings                                                |
| Projected 836 ± 160, from 10 techniques practised                                |
|                                                                                  |
| ( easy 133 )   ( medium 663 )   ( hard 236 )                                     |
|                                                                                  |
| ( dynamic-programming 342 )   ( depth-first-search 168 )   ( sorting 157 )       |
| ( greedy 130 )   ( two-pointers 81 )   ( binary-search 70 )   …                  |
|                                                                                  |
| Every problem  1032                                                              |
|   Minimum Cart Trips   (medium)                            never attempted       |
|   greedy · two-pointers                                                          |
|   Trim the Ends         (hard)                              never attempted      |
|   prefix-sum · sliding-window                                                    |
|                                                                                  |
| ( Previous )   Page 1 of 52   ( Next )                                           |
+----------------------------------------------------------------------------------+
```

- Problems is selected in the Algorithms submenu. The timed challenge
  appears above the filters as Cold problem.
- A tag is a technique the listing holds, with how many problems carry it. A
  picked tag is marked. The difficulties are the three a problem can carry,
  in the order a solver reads them.
- The tags keep the order the whole listing gives, and each count holds a fixed
  width, so picking a filter moves no row of the page.
- A problem is shown where it carries any tag the user picked and sits at any
  difficulty they asked for. Two techniques ask for the problems of either,
  where a technique and a difficulty ask for the problems of both.
- Each chip counts what pressing it would leave: the difficulties count what
  the tags left, and the tags count what the difficulties left.
- The tags picked are in the URL, so a filtered listing is a link the user can
  keep.
- A row names the problem's techniques under its title, since the counts take
  the right of the row. It carries no statement, as a candidate carries none.
- The listing is read in pages of twenty rows, and the page is in the URL
  beside the tags. Picking a tag returns the listing to its first page.
- The problem's page is the one a technique's candidates open, and the way back
  then names the listing.
