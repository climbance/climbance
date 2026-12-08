import { useState } from 'react'

import { Button, PageSection, PickRow, Tag } from 'climbance'

// each cell sits on the page ground, as in the app: on the card page's white a panel shows no edge

export const Prose = () => (
  <div className="rounded-lg bg-background p-4">
    <PageSection id="brief" title="The brief">
      <p className="max-w-prose">
        Reach for binary search when a yes-or-no question about a value flips exactly once as
        the value grows. The search finds the first value where the answer turns to yes.
      </p>
    </PageSection>
  </div>
)

export const Rows = () => (
  <div className="rounded-lg bg-background p-4">
    <PageSection id="ladder" title="The ladder" count={3} body="rows">
      <PickRow
        to="/algorithms/problems/p-31"
        title="Smallest feasible speed"
        badge={<Tag>medium</Tag>}
        stats={[{ label: 'attempts', value: 2 }]}
      />
      <PickRow
        to="/algorithms/problems/p-44"
        title="First late delivery"
        badge={<Tag>easy</Tag>}
        stats={[{ label: 'attempts', value: 0 }]}
      />
      <PickRow
        to="/algorithms/problems/p-52"
        title="Minimum ship capacity"
        badge={<Tag>hard</Tag>}
        stats={[{ label: 'attempts', value: 3 }]}
      />
    </PageSection>
  </div>
)

export const WithAside = () => (
  <div className="rounded-lg bg-background p-4">
    <PageSection
      id="requests"
      title="Retirement requests"
      count={2}
      aside={
        <Button variant="link" size="compact">
          Show answered
        </Button>
      }
    >
      <p className="text-meta text-muted-foreground">
        Two requests name a problem whose cases do not decide its statement.
      </p>
    </PageSection>
  </div>
)

export const Collapsible = () => {
  const [closed, setClosed] = useState(false)
  return (
    <div className="space-y-section rounded-lg bg-background p-4">
      <PageSection
        id="optional-open"
        title="Optional topics"
        closed={closed}
        onToggle={() => setClosed(!closed)}
      >
        <p>Descriptors, metaclasses and the import system.</p>
      </PageSection>
      <PageSection id="optional-closed" title="Lessons" sub closed onToggle={() => {}}>
        <p>Hidden while closed.</p>
      </PageSection>
    </div>
  )
}
