import { Label, RadioGroup, RadioGroupItem } from 'climbance'

const MODES: [string, string][] = [
  ['none', 'Nothing went wrong'],
  ['speed', 'I got there, slower than I should have'],
  ['rust', 'I held the form and did not reach it'],
  ['gap', 'I did not hold the form'],
  ['syntax', 'I slipped writing code I know'],
]

export const FailureMode = () => (
  <fieldset className="space-y-2">
    <legend className="mb-2 font-medium">Why did it go that way?</legend>
    <RadioGroup defaultValue="rust">
      {MODES.map(([mode, gloss]) => (
        <div key={mode} className="flex items-center gap-2">
          <RadioGroupItem id={`mode-${mode}`} value={mode} />
          <Label htmlFor={`mode-${mode}`} className="gap-2">
            <span className="font-mono">{mode}</span>
            <span className="text-muted-foreground">{gloss}</span>
          </Label>
        </div>
      ))}
    </RadioGroup>
    <p className="text-meta text-muted-foreground">
      This question is optional, and skipping it leaves the attempt unlabelled.
    </p>
  </fieldset>
)

export const States = () => (
  <RadioGroup defaultValue="checked">
    <div className="flex items-center gap-2">
      <RadioGroupItem id="radio-off" value="off" />
      <Label htmlFor="radio-off">Unchecked</Label>
    </div>
    <div className="flex items-center gap-2">
      <RadioGroupItem id="radio-checked" value="checked" />
      <Label htmlFor="radio-checked">Checked</Label>
    </div>
    <div className="flex items-center gap-2">
      <RadioGroupItem id="radio-disabled" value="disabled" disabled />
      <Label htmlFor="radio-disabled">Disabled</Label>
    </div>
    <div className="flex items-center gap-2">
      <RadioGroupItem id="radio-invalid" value="invalid" aria-invalid />
      <Label htmlFor="radio-invalid">Invalid</Label>
    </div>
  </RadioGroup>
)
