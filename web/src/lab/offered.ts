import type { ListedLab, OfferedScenario } from '@climb/core'

import { api } from '@/api/client'

export type Offered = { scenarios: OfferedScenario[]; labs: ListedLab[] }

// what a user can start, with the labs they have
export async function offered(signal: AbortSignal) {
  const [scenarios, labs] = await Promise.all([
    api.GET('/api/lab/scenarios', { signal }),
    api.GET('/api/labs', { signal }),
  ])
  return scenarios.data && labs.data
    ? { data: { scenarios: scenarios.data, labs: labs.data } }
    : { error: scenarios.error ?? labs.error }
}
