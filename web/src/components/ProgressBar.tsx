type Props = { value: number; total: number; label: string }

export function ProgressBar({ value, total, label }: Props) {
  const share = total === 0 ? 0 : Math.min(1, value / total)
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      className="h-1 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
    </div>
  )
}
