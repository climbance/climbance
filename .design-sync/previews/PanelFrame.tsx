import { PanelFrame, PanelStrip } from 'climbance'

// a panel with no inset, for one headed by its strip

export const Headed = () => (
  <div className="rounded-lg bg-background p-4">
    <PanelFrame>
      <PanelStrip>
        <h3 className="font-medium">Form 2</h3>
        <span className="ml-auto text-meta">recalled 3d ago</span>
      </PanelStrip>
      <div className="px-4 py-3">
        <p>When the answer flips once along a sorted range, find the first index where it holds.</p>
      </div>
    </PanelFrame>
  </div>
)
