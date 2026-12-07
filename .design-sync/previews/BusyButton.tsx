import { BusyButton } from 'climbance'

// a busy press keeps its label and width under a spinner, and the press beside it waits;
// the line beside them says what runs
export const Running = () => (
  <div className="flex flex-wrap items-center gap-2">
    <BusyButton variant="outline" busy>
      Run
    </BusyButton>
    <BusyButton busy={false} disabled>
      Submit
    </BusyButton>
    <span className="text-meta text-muted-foreground">Running 3 cases…</span>
  </div>
)

export const Idle = () => (
  <div className="flex flex-wrap items-center gap-2">
    <BusyButton variant="outline" busy={false}>
      Run
    </BusyButton>
    <BusyButton busy={false}>Submit</BusyButton>
  </div>
)

export const Small = () => (
  <BusyButton variant="outline" size="sm" busy>
    Export
  </BusyButton>
)
