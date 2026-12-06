import { Label, Textarea } from 'climbance'

export const Note = () => (
  <div className="max-w-form space-y-1">
    <Label htmlFor="report-note">What is wrong</Label>
    <Textarea
      id="report-note"
      rows={4}
      defaultValue="The statement says the piles are non-empty, but the third case passes an empty list."
    />
  </div>
)

export const States = () => (
  <div className="max-w-form space-y-2">
    <Textarea placeholder="Ask about your approach or code" />
    <Textarea disabled defaultValue="Why does lo + 1 skip the answer when hi is inclusive?" />
    <Textarea aria-invalid defaultValue="" placeholder="Your note" />
  </div>
)
