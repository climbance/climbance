import { Button } from 'climbance'

export const Variants = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button>Start the sitting</Button>
    <Button variant="secondary">Reveal the form</Button>
    <Button variant="outline">Pause</Button>
    <Button variant="ghost">Hide</Button>
    <Button variant="link">binary-search</Button>
    <Button variant="destructive">Delete account</Button>
  </div>
)

export const Sizes = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button size="xs">Extra small</Button>
    <Button size="sm" variant="outline">Retry</Button>
    <Button>Submit</Button>
    <Button size="lg">Start the next problem</Button>
  </div>
)

export const Disabled = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Button disabled>Running…</Button>
    <Button variant="outline" disabled>Pause</Button>
  </div>
)
