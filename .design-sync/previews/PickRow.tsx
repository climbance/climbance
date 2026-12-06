import { Button, PickList, PickPanel, PickRow, Tag } from 'climbance'

// each cell sits on the page ground, as in the app: on the card page's white a panel shows no edge

export const Problems = () => (
  <div className="rounded-lg bg-background p-4">
    <PickPanel>
      <PickRow
        to="/algorithms/problems/p-31"
        title="Smallest feasible speed"
        badge={<Tag>medium</Tag>}
        note="binary-search · greedy"
        mono
        stats={[
          { label: 'attempts', value: 2 },
          { label: 'solved', value: '1/2' },
          { label: 'last', value: '6d ago' },
        ]}
      />
      <PickRow
        to="/algorithms/problems/p-44"
        title="Next warmer day"
        badge={<Tag>easy</Tag>}
        note="monotonic-stack"
        mono
        stats={[{ label: 'attempts', value: 0 }]}
      />
    </PickPanel>
  </div>
)

export const WithProgress = () => (
  <div className="rounded-lg bg-background p-4">
    <PickPanel>
      <PickRow
        to="/knowledge/py"
        title="Python"
        note="Core language, the standard library and packaging"
        progress={{ value: 84, total: 140, label: 'Questions passed' }}
        stats={[{ label: 'due', value: 12 }]}
      />
      <PickRow
        to="/knowledge/sd"
        title="System design"
        badge={<Tag>paused</Tag>}
        note="Queues, caches and the trade-offs between them"
        progress={{ value: 9, total: 96, label: 'Questions passed' }}
        stats={[{ label: 'due', value: 0 }]}
      />
    </PickPanel>
  </div>
)

export const Rungs = () => (
  <div className="rounded-lg bg-background p-4">
    <PickPanel>
      <PickRow
        to="/algorithms/problems/p-31"
        lead={<span className="w-4 text-verdict-passed">✓</span>}
        title="Smallest feasible speed"
        badge={<Tag>required</Tag>}
        stats={[{ label: 'attempts', value: 3 }]}
      />
      <PickRow
        to="/algorithms/problems/p-52"
        lead={<span className="w-4" />}
        title="Minimum ship capacity"
        badge={<Tag>required</Tag>}
        stats={[{ label: 'attempts', value: 0 }]}
      />
      <PickRow
        to="/knowledge/py/lessons/descriptors"
        lead={<span className="w-4" />}
        title="Descriptors"
        note="Opens once Classes is done"
        dim
        stats={[]}
      />
    </PickPanel>
  </div>
)

export const WithAside = () => (
  <div className="rounded-lg bg-background p-4">
    <PickPanel>
      <PickRow
        title="Chrome on macOS"
        note="Signed in 3 Dec · last seen today"
        stats={[]}
        aside={
          <Button variant="outline" size="sm">
            Sign out
          </Button>
        }
      />
      <PickRow
        title="Climbance on Android"
        note="Signed in 12 Nov · last seen 2d ago"
        stats={[]}
        aside={
          <Button variant="outline" size="sm">
            Sign out
          </Button>
        }
      />
    </PickPanel>
  </div>
)

// one line a row in a narrow column, as a card's rungs: a mark only where one is due
export const Dense = () => (
  <div className="w-80 rounded-lg bg-card p-4">
    <PickList>
      <PickRow dense to="/algorithms/problems/p-31" lead={<span className="text-verdict-passed">✓</span>} title="Smallest feasible speed" stats={[]} aside={<Tag>medium</Tag>} />
      <PickRow dense to="/algorithms/problems/p-52" lead={<span className="text-primary">→</span>} title="Minimum ship capacity" stats={[]} aside={<Tag>hard</Tag>} />
      <PickRow
        dense
        to="/algorithms/problems/p-60"
        title="Bursts with exactly k peaks over a threshold"
        stats={[]}
        aside={
          <>
            <Tag>optional</Tag>
            <Tag>medium</Tag>
          </>
        }
      />
    </PickList>
  </div>
)
