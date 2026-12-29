# The start screen

The AI Engineering home at `/ai-engineering`, where a user starts a lab or
returns to one. `packages/core/src/labstart.ts` computes what it lists, and
`web/src/lab/HomePage.tsx` draws it.

- **The page leads with the lab last used, unless it is finished.** Below come
  the challenges in their order, the open lab, and the earlier labs with the
  last used first.
- **A finished lab gives its place at the top to the next challenge**, which
  [the goal's panel](goal.md) offers too. The finished lab stays among the
  earlier labs.
- **A challenge is marked as finished** once any of the user's labs passed it.
- **A user with no lab is offered the first challenge instead.** The other
  scenarios stay open below it. The author chooses the first challenge by its
  place in the [order](../../../content-repo/challenges.md#the-order). A store
  with no challenge leads with the open lab.
- **A scenario without a lab offers Start.** A scenario with one offers
  Continue, for the lab last used, and Start again. Starting again creates
  another lab and keeps the earlier one.
- **A row says when its lab was used**: minutes or hours ago, then the date and
  the time. Two labs from one scenario share a title, so the time tells them
  apart.
- **A challenge's row shows its goal.** The lab shows it
  [above the canvas](goal.md).
- **A draft carries a tag**, and only the author is offered it.
- **A second press while a lab is being created does nothing.** A press after a
  lost answer sends the same `client_id`, so the engine answers the lab it
  already created.
- **`/ai-engineering/lab` leads to this page.** An address that opened a lab
  by itself would create one for a new user, who chose none.
