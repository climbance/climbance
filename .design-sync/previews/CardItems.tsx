import { CardItems } from 'climbance'

// one card per row, the same on Overview and Cards; each cell sits on the page ground, as in the app.
// Line 2 names what happens next, the rungs solved sit on the right until a card is kept, a card not
// started counts its problems, and a long name wraps under itself, keeping the right slot on the row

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
          summary: '',
          requires: [],
          started: { steps: steps(0), line: 'Next: Harbour Crane Shifts', count: '3 of 7 rungs' },
          problems: null,
        },
        {
          slug: 'two-pointers',
          name: 'Two pointers',
          summary: '',
          requires: [],
          started: { steps: steps(1), line: 'Check opens in 6 days', count: '6 of 6 rungs' },
          problems: null,
        },
        {
          slug: 'prefix-sum',
          name: 'Prefix sums',
          summary: '',
          requires: [],
          started: { steps: steps(2), line: 'Next: recall Running total', count: '5 of 5 rungs' },
          problems: null,
        },
        {
          slug: 'binary-search',
          name: 'Binary search',
          summary: '',
          requires: [],
          started: { steps: steps(2, true), line: 'Next: recall Lower bound', count: '4 of 4 rungs' },
          problems: null,
        },
        {
          slug: 'hashing',
          name: 'Hashing',
          summary: '',
          requires: [],
          started: { steps: steps(3), line: 'Review due: Seen set', count: null },
          problems: null,
        },
        {
          slug: 'stack',
          name: 'Stack',
          summary: '',
          requires: [],
          started: { steps: steps(3), line: 'Last studied 2 weeks ago', count: null },
          problems: null,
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
          problems: '6 problems',
        },
        {
          slug: 'monotonic-stack',
          name: 'Monotonic stack',
          summary: 'Keep a stack in order, popping what the new item makes useless, to find the next larger item.',
          requires: ['stack'],
          started: null,
          problems: '8 problems',
        },
      ]}
    />
  </div>
)

export const LongName = () => (
  <div className="max-w-sm rounded-lg bg-background p-4">
    <CardItems
      names={names}
      items={[
        {
          slug: 'dp-knapsack-01',
          name: 'DP: knapsack, 0/1 and unbounded, over a budget of weights',
          summary: 'Choose items to hit a target or get the most from a budget.',
          requires: ['hashing', 'stack'],
          started: null,
          problems: '12 problems',
        },
        {
          slug: 'depth-first-search',
          name: 'Depth-first search: reach everything, one branch at a time',
          summary: '',
          requires: [],
          started: { steps: steps(0), line: 'Next: Island Count', count: '1 of 9 rungs' },
          problems: null,
        },
      ]}
    />
  </div>
)
