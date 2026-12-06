import { ElapsedClock } from 'climbance'

export const Frozen = () => <ElapsedClock elapsedSec={724} receivedAt={0} running={false} />

export const NotStarted = () => <ElapsedClock elapsedSec={null} receivedAt={0} running={false} />

export const OverAnHour = () => <ElapsedClock elapsedSec={3725} receivedAt={0} running={false} />

export const InTheSittingBar = () => (
  <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
    <span className="text-meta text-muted-foreground">Koko eating bananas</span>
    <span className="ml-auto">
      <ElapsedClock elapsedSec={1287} receivedAt={0} running={false} />
    </span>
  </div>
)
