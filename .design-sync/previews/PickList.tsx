import { PanelFrame, PanelStrip, PickList, PickRow } from 'climbance'

// the rows alone, for a panel another part draws, as a card's section under its strip

export const UnderAStrip = () => (
  <div className="rounded-lg bg-background p-4">
    <PanelFrame>
      <PanelStrip>
        <h3 className="font-medium">Practised by</h3>
      </PanelStrip>
      <PickList>
        <PickRow to="/algorithms/problems/p-12" title="Longest calm stretch" note="sliding-window" mono stats={[{ label: 'attempts', value: 3 }]} />
        <PickRow to="/algorithms/problems/p-19" title="Harbour crane shifts" note="sliding-window" mono stats={[{ label: 'attempts', value: 0 }]} />
      </PickList>
    </PanelFrame>
  </div>
)
