import { Checkbox, Label } from 'climbance'

export const Claim = () => (
  <fieldset className="space-y-2">
    <legend className="mb-2 font-medium">Which techniques did your code use?</legend>
    <div className="flex items-center gap-2">
      <Checkbox id="claim-binary-search" defaultChecked />
      <Label htmlFor="claim-binary-search">binary-search</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="claim-two-pointers" />
      <Label htmlFor="claim-two-pointers">two-pointers</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="claim-prefix-sums" defaultChecked />
      <Label htmlFor="claim-prefix-sums">prefix-sums</Label>
    </div>
    <div className="flex items-center gap-2 pt-1">
      <Checkbox id="claim-declined" />
      <Label htmlFor="claim-declined">None of these</Label>
    </div>
  </fieldset>
)

export const States = () => (
  <div className="space-y-2">
    <div className="flex items-center gap-2">
      <Checkbox id="state-off" />
      <Label htmlFor="state-off">Unchecked</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="state-on" defaultChecked />
      <Label htmlFor="state-on">Checked</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="state-disabled" disabled />
      <Label htmlFor="state-disabled">Disabled</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="state-disabled-on" disabled defaultChecked />
      <Label htmlFor="state-disabled-on">Disabled, checked</Label>
    </div>
    <div className="flex items-center gap-2">
      <Checkbox id="state-invalid" aria-invalid />
      <Label htmlFor="state-invalid">Invalid</Label>
    </div>
  </div>
)
