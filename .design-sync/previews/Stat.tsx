import { Panel, Stat, Stats } from 'climbance'

// one count and what it counts; a panel's counts sit in a Stats row

export const Counts = () => (
  <div className="rounded-lg bg-background p-4">
    <Panel>
      <Stats>
        <Stat value={12} label="due" />
        <Stat value="3 / 8" label="passed" />
      </Stats>
    </Panel>
  </div>
)
