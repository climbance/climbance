import { StepMark, StepStrip } from 'climbance'

// a started card's four stages: the strip on its page, the mark in its row

const view = (at: number, lapsed = false) => {
  const names = ['Learn', 'Wait', 'Check', 'Kept']
  return {
    steps: names.map((label, n) => ({ label, mark: n < at ? 'done' : n === at ? 'current' : 'ahead' })),
    current: lapsed ? 'Check again' : names[at],
    spoken: `Step ${at + 1} of 4: ${names[at]}`,
    lapsed,
    line: ['Solve the required rungs.', 'The check opens on 30 Nov.', 'Recall each form, then solve a new problem.', 'A short review comes back now and then.'][at],
  } as const
}

export const Strip = () => (
  <div className="max-w-sm">
    <StepStrip view={view(1)} />
  </div>
)

export const Marks = () => (
  <div className="flex flex-col gap-2">
    <StepMark view={view(0)} />
    <StepMark view={view(1)} />
    <StepMark view={view(2)} />
    <StepMark view={view(2, true)} />
    <StepMark view={view(3)} />
  </div>
)
