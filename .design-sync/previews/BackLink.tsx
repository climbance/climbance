import { BackLink } from 'climbance'

export const Default = () => <BackLink to="/ai-engineering/tasks" label="AI tasks" />

export const AboveATitle = () => (
  <div className="space-y-1">
    <BackLink to="/cards" label="Cards" />
    <h1 className="text-headline">Binary search</h1>
  </div>
)
