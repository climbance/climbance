import { Button, PageHeader } from 'climbance'

export const SectionRoot = () => (
  <PageHeader
    title="Problems"
    note="Every problem the engine wrote, with its techniques and your record on each."
  />
)

export const WithBreadcrumbs = () => (
  <PageHeader
    breadcrumbs={[
      { label: 'Fundamentals', href: '/knowledge' },
      { label: 'Python', href: '/knowledge/py' },
    ]}
    title="Foundations exam"
    note="Twenty questions sampled from every group you have opened. The schedule ignores none of them."
  />
)

export const WithBack = () => (
  <PageHeader
    back={{ to: '/algorithms/cards/binary-search', label: 'Binary search' }}
    title="Lower bound on a half-open interval"
    note="Pick the line that completes the form."
  />
)

export const WithAside = () => (
  <PageHeader
    title="Review queue"
    aside={
      <Button variant="outline" size="compact">
        Stop
      </Button>
    }
  />
)
