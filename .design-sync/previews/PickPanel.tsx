import { PickPanel, PickRow, Tag } from 'climbance'

// the bordered panel a list of PickRows sits in, each row divided by a hairline

export const Rows = () => (
  <div className="rounded-lg bg-background p-4">
    <PickPanel>
      <PickRow to="/algorithms/problems/p-31" title="Smallest feasible speed" badge={<Tag>medium</Tag>} note="binary-search" mono stats={[{ label: 'attempts', value: 2 }]} />
      <PickRow to="/algorithms/problems/p-44" title="Next warmer day" badge={<Tag>easy</Tag>} note="monotonic-stack" mono stats={[{ label: 'attempts', value: 0 }]} />
    </PickPanel>
  </div>
)
