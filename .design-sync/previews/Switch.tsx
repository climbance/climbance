import { Switch } from 'climbance'

const Row = ({ children }: { children: React.ReactNode }) => (
  <label className="flex min-h-12 w-72 items-center justify-between gap-3 text-meta font-medium">
    Include in daily study
    {children}
  </label>
)

export const Off = () => <Row><Switch /></Row>

export const On = () => <Row><Switch defaultChecked /></Row>

export const Disabled = () => (
  <div className="space-y-1">
    <Row><Switch disabled /></Row>
    <Row><Switch disabled defaultChecked /></Row>
  </div>
)
