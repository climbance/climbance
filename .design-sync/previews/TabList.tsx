import { Tab, TabList } from 'climbance'

// a row of tabs; the caller sets its height and spacing

export const Pane = () => (
  <div className="rounded-lg bg-card">
    <TabList label="Problem" className="h-8 border-b px-2 text-meta">
      <Tab selected onSelect={() => {}}>Problem</Tab>
      <Tab selected={false} onSelect={() => {}}>Submissions</Tab>
      <Tab selected={false} onSelect={() => {}} tone="passed">Submission 2</Tab>
    </TabList>
  </div>
)
