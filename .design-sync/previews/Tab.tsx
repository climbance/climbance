import { Tab, TabList } from 'climbance'

const none = () => {}

export const States = () => (
  <TabList label="Panes" className="h-10 border-b">
    <Tab selected onSelect={none}>Statement</Tab>
    <Tab selected={false} onSelect={none}>Submissions</Tab>
  </TabList>
)

export const Closable = () => (
  <TabList label="Opened submissions" className="h-10 border-b">
    <Tab
      selected
      onSelect={none}
      tone="text-verdict-wrong"
      close={{ label: 'Close Wrong answer', onClose: none }}
    >
      Wrong answer
    </Tab>
    <Tab
      selected={false}
      onSelect={none}
      tone="text-verdict-passed"
      close={{ label: 'Close Accepted', onClose: none }}
    >
      Accepted
    </Tab>
  </TabList>
)
