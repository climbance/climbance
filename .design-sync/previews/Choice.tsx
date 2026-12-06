import { Choice, Label, RadioGroup, RadioGroupItem, ToggleGroup, ToggleGroupItem } from 'climbance'

export const Levels = () => (
  <Choice label="Level">
    <ToggleGroup type="single" variant="outline" defaultValue="foundation">
      <ToggleGroupItem value="foundation">Foundation</ToggleGroupItem>
      <ToggleGroupItem value="associate">Associate</ToggleGroupItem>
      <ToggleGroupItem value="professional">Professional</ToggleGroupItem>
    </ToggleGroup>
  </Choice>
)

export const ExamSize = () => (
  <div className="space-y-stack">
    <Choice label="Questions">
      <RadioGroup defaultValue="20">
        <div className="flex items-center gap-2">
          <RadioGroupItem id="size-10" value="10" />
          <Label htmlFor="size-10">10 questions</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="size-20" value="20" />
          <Label htmlFor="size-20">20 questions</Label>
        </div>
      </RadioGroup>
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
