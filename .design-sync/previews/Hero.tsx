import { Button, Hero } from 'climbance'

export const NextPick = () => (
  <Hero
    label="Practise next"
    title="Smallest feasible speed"
    note="Binary search on the answer. Your spaced check on the lower-bound form falls owed today."
  >
    <Button size="hero">Solve the problem</Button>
  </Hero>
)

export const TwoActs = () => (
  <Hero label="Practise next" title="Monotonic stack">
    <Button size="hero">Start the card</Button>
    <Button size="hero" variant="outline">
      Browse problems
    </Button>
  </Hero>
)

export const NoTitle = () => (
  <Hero label="Practise next">
    <Button size="hero">Browse problems</Button>
  </Hero>
)
