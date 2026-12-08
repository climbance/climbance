import { Button, Panel, PanelFrame, PanelStrip, Stat, Stats, Tag } from 'climbance'

// each cell sits on the page ground, as in the app: on the card page's white a panel shows no edge

export const Counts = () => (
  <div className="rounded-lg bg-background p-4">
    <Panel>
      <Stats>
        <Stat value={48} label="problems" />
        <Stat value={14} label="techniques" />
        <Stat value="1/2" label="solved" />
      </Stats>
    </Panel>
  </div>
)

export const WithAct = () => (
  <div className="rounded-lg bg-background p-4">
    <Panel>
      <div className="flex flex-wrap items-center gap-stack">
        <p className="flex-1 text-meta text-muted-foreground">
          Your record: every attempt, claim and answer you have written, as one JSON file.
        </p>
        <Button variant="outline">Export the record</Button>
      </div>
    </Panel>
  </div>
)

export const Lesson = () => (
  <div className="rounded-lg bg-background p-4">
    <Panel>
      <p className="font-medium">Why the interval is half-open</p>
      <p className="text-meta text-muted-foreground">Read before the new questions</p>
      <p className="text-meta">Teaches bisect and the insertion point.</p>
      <div>
        <Button variant="outline" size="compact">
          Read the lesson
        </Button>
      </div>
    </Panel>
  </div>
)

export const FrameWithStrip = () => (
  <div className="rounded-lg bg-background p-4">
    <PanelFrame>
      <PanelStrip>
        <h3 className="font-medium">Lower bound on a half-open interval</h3>
        <Tag>core</Tag>
        <Tag>speedup</Tag>
        <span className="ml-auto text-meta">recalled 3d ago</span>
      </PanelStrip>
      <div className="space-y-stack px-4 py-3">
        <p>When the answer flips once along a sorted range, find the first index where it holds.</p>
      </div>
    </PanelFrame>
  </div>
)
