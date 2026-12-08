import { PanelFrame, PanelStrip, Tag } from 'climbance'

// the strip heading a panel: it names what the panel holds, on the tint

export const WithTags = () => (
  <div className="rounded-lg bg-background p-4">
    <PanelFrame>
      <PanelStrip>
        <h3 className="font-medium">Lower bound on a half-open interval</h3>
        <Tag>core</Tag>
        <span className="ml-auto text-meta">never recalled</span>
      </PanelStrip>
      <div className="px-4 py-3 text-meta text-muted-foreground">The form's trigger and code read here.</div>
    </PanelFrame>
  </div>
)
