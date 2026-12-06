import { Button, Hero } from 'climbance'

export const NextPick = () => (
  <Hero
    label="Practise next"
    title="Smallest feasible speed"
    note="Binary search on the answer. Your spaced check on the lower-bound form falls owed today."
  >
    <Button size="lg">Solve the problem</Button>
  </Hero>
)

export const TwoActs = () => (
  <Hero label="Practise next" title="Monotonic stack">
    <Button size="lg">Start the card</Button>
    <Button size="lg" variant="outline">
      Browse problems
    </Button>
  </Hero>
)

export const NoTitle = () => (
  <Hero label="Practise next">
    <Button size="lg">Browse problems</Button>
  </Hero>
)
