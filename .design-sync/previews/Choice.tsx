import { Choice, ToggleGroup, ToggleGroupItem } from 'climbance'

export const Levels = () => (
  <Choice label="Level">
    <ToggleGroup type="single" variant="outline" defaultValue="foundation">
      <ToggleGroupItem value="foundation">Foundation</ToggleGroupItem>
      <ToggleGroupItem value="associate">Associate</ToggleGroupItem>
      <ToggleGroupItem value="professional">Professional</ToggleGroupItem>
    </ToggleGroup>
  </Choice>
)

export const TestSize = () => (
  <div className="space-y-stack">
    <Choice label="Questions">
      <ToggleGroup type="single" variant="outline" defaultValue="20">
        <ToggleGroupItem value="10" className="tabular-nums">10</ToggleGroupItem>
        <ToggleGroupItem value="20" className="tabular-nums">20</ToggleGroupItem>
        <ToggleGroupItem value="34" className="tabular-nums">All 34</ToggleGroupItem>
      </ToggleGroup>
    </Choice>
    <Choice label="Kind">
      <ToggleGroup type="single" variant="outline" defaultValue="all">
        <ToggleGroupItem value="all">all</ToggleGroupItem>
        <ToggleGroupItem value="choice">choice</ToggleGroupItem>
        <ToggleGroupItem value="short">short</ToggleGroupItem>
        <ToggleGroupItem value="open">open</ToggleGroupItem>
      </ToggleGroup>
    </Choice>
  </div>
)
