import { Checkbox, Input, Label } from 'climbance'

export const ForAField = () => (
  <div className="w-72 space-y-1">
    <Label htmlFor="exam-size">Questions</Label>
    <Input id="exam-size" inputMode="numeric" className="w-24 tabular-nums" defaultValue="25" />
  </div>
)

export const ForAChoice = () => (
  <div className="space-y-2">
    <div className="flex items-center gap-2">
      <Checkbox id="label-claim" defaultChecked />
      <Label htmlFor="label-claim">binary-search</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="label-disabled" disabled />
      <Label htmlFor="label-disabled">monotonic-stack</Label>
    </div>
  </div>
)

export const WithGloss = () => (
  <Label className="gap-2">
    <span className="font-mono">rust</span>
    <span className="text-muted-foreground">I held the form and did not reach it</span>
  </Label>
)
