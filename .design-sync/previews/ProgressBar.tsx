import { ProgressBar } from 'climbance'

export const Shares = () => (
  <div className="max-w-xs space-y-stack">
    {[
      [0, 8, 'not started'],
      [5, 8, 'rungs solved'],
      [8, 8, 'ladder solved'],
    ].map(([value, total, label]) => (
      <div key={label as string} className="space-y-1">
        <span className="text-meta text-muted-foreground">
          {value}/{total} {label}
        </span>
        <ProgressBar value={value as number} total={total as number} label={label as string} />
      </div>
    ))}
  </div>
)

export const InARow = () => (
  <div className="max-w-xs space-y-1">
    <div className="flex items-baseline justify-between text-meta">
      <span className="font-semibold">Python</span>
      <span className="tabular-nums text-muted-foreground">84/140 passed</span>
    </div>
    <ProgressBar value={84} total={140} label="Questions passed" />
  </div>
)
