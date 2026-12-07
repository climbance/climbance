import { CardItems } from 'climbance'

// one card per row, the same on Overview and Cards; each cell sits on the page ground, as in the app

const steps = (at: number, lapsed = false) => {
  const names = ['Learn', 'Wait', 'Check', 'Kept']
  return {
    steps: names.map((label, n) => ({ label, mark: n < at ? 'done' : n === at ? 'current' : 'ahead' })),
    current: lapsed ? 'Check again' : names[at],
    spoken: `Step ${at + 1} of 4: ${names[at]}`,
    lapsed,
    line: '',
  } as const
}
const names = new Map([
  ['hashing', 'Hashing'],
  ['stack', 'Stack'],
])

export const Started = () => (
  <div className="rounded-lg bg-background p-4">
    <CardItems
      names={names}
      items={[
        {
          slug: 'sliding-window',
          name: 'Sliding window',
          summary: 'Grow and shrink a window over a list, keeping its total as it moves.',
          requires: ['hashing'],
          started: {
            last: 'Last studied today',
            steps: steps(0),
            line: '3 of 7 rungs solved · Next: Harbour Crane Shifts',
            progress: { solved: 3, rungs: 7 },
            ability: 'Ability 1480 ± 120',
          },
        },
        {
          slug: 'two-pointers',
          name: 'Two pointers',
          summary: 'Move two indexes toward each other across a sorted list.',
          requires: [],
          started: {
            last: 'Last studied 3 days ago',
            steps: steps(1),
            line: '6 of 6 rungs solved · Check opens 30 Nov',
            progress: { solved: 6, rungs: 6 },
            ability: null,
          },
        },
        {
          slug: 'hashing',
          name: 'Hashing',
          summary: 'Keep what you have seen in a set or a map, so each check is one lookup.',
          requires: [],
          started: {
            last: 'Last studied 2 weeks ago',
            steps: steps(3),
            line: 'Review due: Seen set',
            progress: null,
            ability: null,
          },
        },
      ]}
    />
  </div>
)

export const NotStarted = () => (
  <div className="rounded-lg bg-background p-4">
    <CardItems
      names={names}
      items={[
        {
          slug: 'prefix-sum',
          name: 'Prefix sums',
          summary: 'Store running totals once, then read any range in one step.',
          requires: [],
          started: null,
        },
        {
          slug: 'monotonic-stack',
          name: 'Monotonic stack',
          summary: 'Keep a stack in order, popping what the new item makes useless, to find the next larger item.',
          requires: ['stack'],
          started: null,
        },
      ]}
    />
  </div>
)
