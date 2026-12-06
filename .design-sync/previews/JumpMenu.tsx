import { JumpMenu } from 'climbance'

const sections = [
  { id: 'the-invariant', label: 'The invariant' },
  { id: 'lower-bound', label: 'Lower bound' },
  { id: 'upper-bound', label: 'Upper bound' },
  { id: 'searching-the-answer', label: 'Searching the answer' },
  { id: 'off-by-one', label: 'Off-by-one traps' },
]

export const Default = () => <JumpMenu label="Jump to section" items={sections} />

export const InALesson = () => (
  <div className="space-y-stack">
    <p className="text-body">
      Binary search halves a sorted range on every step, so it finds a position in log n
      comparisons. The sections below build the two bounds from one invariant.
    </p>
    <JumpMenu label="Jump to section" items={sections} />
    <h2 className="text-headline">The invariant</h2>
  </div>
)
