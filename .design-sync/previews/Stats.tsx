import { Panel, Stat, Stats } from 'climbance'

export const Corpus = () => (
  <Panel>
    <Stats>
      <Stat value={48} label="problems" />
      <Stat value={14} label="techniques" />
      <Stat value="1/2" label="solved" />
    </Stats>
  </Panel>
)

export const Ability = () => (
  <Panel>
    <Stats>
      <Stat value={1540} label="ability" />
      <Stat value="±110" label="deviation" />
      <Stat value={23} label="sittings" />
      <Stat value="4d" label="since last" />
    </Stats>
  </Panel>
)
