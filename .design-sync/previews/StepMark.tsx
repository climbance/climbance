import { StepMark } from 'climbance'

// a started card's stage, as its row shows it

const view = (at: number, lapsed = false) => {
  const names = ['Learn', 'Wait', 'Check', 'Kept']
  return {
    steps: names.map((label, n) => ({ label, mark: n < at ? 'done' : n === at ? 'current' : 'ahead' })),
    current: lapsed ? 'Check again' : names[at],
    spoken: `Step ${at + 1} of 4: ${names[at]}`,
    lapsed,
    line: '',
  } as const
}

export const Stages = () => (
  <div className="flex flex-col gap-2">
    <StepMark view={view(0)} />
    <StepMark view={view(2)} />
    <StepMark view={view(2, true)} />
    <StepMark view={view(3)} />
  </div>
)
