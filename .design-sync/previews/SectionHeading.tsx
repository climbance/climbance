import { SectionHeading } from 'climbance'

export const WithCount = () => <SectionHeading title="Techniques practised" count={14} />

export const Sub = () => (
  <div className="space-y-stack">
    <SectionHeading title="Searching" />
    <SectionHeading sub title="Lessons" count={4} />
  </div>
)

export const WithAside = () => (
  <SectionHeading
    title="Problems matching your filter"
    count={9}
    aside={
      <button type="button" className="underline-offset-4 hover:underline">
        Clear the filter
      </button>
    }
  />
)

export const Toggle = () => (
  <div className="space-y-stack">
    <SectionHeading title="Optional topics" onToggle={() => {}} closed={false} />
    <SectionHeading title="Answered requests" count={6} onToggle={() => {}} closed />
  </div>
)
