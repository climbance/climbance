import { Inline } from 'climbance'

export const Claim = () => (
  <p className="text-body">
    <Inline text="`bisect_left` returns the first index whose value is not less than `x`, so `len(xs)` means every value is smaller." />
  </p>
)

export const QuestionPrompt = () => (
  <p className="text-meta text-muted-foreground">
    <Inline text="What does `dict.setdefault(k, [])` return when `k` is already present?" />
  </p>
)

export const PlainProse = () => (
  <p className="text-body">
    <Inline text="A half-open interval keeps the two ends comparable after every step." />
  </p>
)
