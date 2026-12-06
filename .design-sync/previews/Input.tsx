import { Button, Input, Label } from 'climbance'

export const Setting = () => (
  <div className="max-w-form space-y-stack">
    <div className="flex flex-wrap items-center gap-stack">
      <Label htmlFor="new_per_day" className="flex-1">New questions per day</Label>
      <Input id="new_per_day" inputMode="numeric" className="w-24 tabular-nums" defaultValue="20" />
      <span className="w-20 text-meta text-muted-foreground">0 to 200</span>
    </div>
    <div className="flex flex-wrap items-center gap-stack">
      <Label htmlFor="exam_size" className="flex-1">Exam size</Label>
      <Input id="exam_size" inputMode="numeric" className="w-24 tabular-nums" defaultValue="900" aria-invalid />
      <span className="w-20 text-meta text-muted-foreground">1 to 500</span>
    </div>
  </div>
)

export const WithAction = () => (
  <div className="max-w-form space-y-1">
    <label htmlFor="run-args" className="text-meta text-muted-foreground">Arguments, as a JSON list</label>
    <div className="flex gap-2">
      <Input id="run-args" className="font-mono" defaultValue="[[3, 6, 7, 11], 8]" />
      <Button variant="outline">Run</Button>
    </div>
  </div>
)

export const States = () => (
  <div className="w-72 space-y-2">
    <Input placeholder="Search techniques" />
    <Input defaultValue="binary-search" />
    <Input defaultValue="sliding-window" disabled />
    <Input defaultValue="-3" aria-invalid />
  </div>
)
