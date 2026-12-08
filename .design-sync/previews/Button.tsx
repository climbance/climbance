import { Button } from 'climbance'

export const Variants = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button>Solve the problem</Button>
    <Button variant="secondary">Reveal the form</Button>
    <Button variant="outline">Pause</Button>
    <Button variant="ghost">Hide</Button>
    <Button variant="link">binary-search</Button>
    <Button variant="destructive">Delete account</Button>
  </div>
)

export const Sizes = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button size="compact" variant="outline">Retry</Button>
    <Button>Submit</Button>
    <Button size="hero">Start the next problem</Button>
  </div>
)

export const Disabled = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button disabled>Submit</Button>
    <Button variant="outline" disabled>Pause</Button>
  </div>
)

export const Busy = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button busy>Submit</Button>
    <Button busy={false}>Submit</Button>
  </div>
)
