import {
  ALGORITHMS_PROBLEMS,
  CLEAR_THE_FILTERS,
  cleared,
  listingFilter,
  listingParams,
  listingQuery,
  listingRow,
  listingView,
  OF,
  OPEN_RANDOM_PROBLEM,
  pickQuery,
  PROBLEMS_NONE,
  PROBLEMS_NONE_MATCH,
  PROBLEMS_NOTE,
  problemsCount,
  SEARCH_BY_TITLE,
  searched,
  SHOW_EVERY_TECHNIQUE,
  STATUS_LABELS,
  techniqueLabels,
  techniqueMenuLabel,
  toggled,
  type ListingFilter,
} from '@climb/core'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Chips } from '@/components/Chips'
import { FilterMenu } from '@/components/FilterMenu'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Pager } from '@/components/Pager'
import { ListedProblems } from '@/components/ProblemRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

// every served problem, one page at a time, where the board reaches them one
// technique at a time. The engine filters, counts, orders and pages:
// `api/problems.md`, and `web-app/pages/problems/listing/` gives the page
export function ProblemsPage() {
  // every filter, the search and the page in the URL, so the way back from a
  // problem returns to the same list
  const [params, setParams] = useSearchParams()
  const filter = listingFilter(params)
  const navigate = useNavigate()
  const [typed, setTyped] = useState(filter.search)
  // a new filter keeps the last page shown until its own arrives
  const listed = useLoaded(
    (signal) => api.GET('/api/problems', { signal, params: { query: listingQuery(filter) } }),
    'problems',
    listingParams({ ...filter, every: false }).toString(),
  )

  function go(next: ListingFilter, replace = false) {
    setParams(listingParams(next), { replace })
  }

  // the search asks the engine once typing pauses, and each pause replaces
  // the address rather than adding a step to the way back
  useEffect(() => {
    if (typed === filter.search) return
    const wait = setTimeout(() => go(searched(filter, typed), true), 250)
    return () => clearTimeout(wait)
  })

  function opened(id: string, drilled: string | null) {
    const query = new URLSearchParams({ from: 'problems', list: listingParams(filter).toString() })
    // the one tag the listing is filtered to is the technique the claim then
    // ticks, as a pick from the board ticks its own
    if (drilled !== null) query.set('technique', drilled)
    return `/algorithms/problems/${encodeURIComponent(id)}?${query.toString()}`
  }

  async function openRandom(drilled: string | null) {
    const { data } = await api.GET('/api/random-problem', { params: { query: pickQuery(filter) } })
    if (data?.problem_id) navigate(opened(data.problem_id, drilled))
  }

  return (
    <section className="space-y-section">
      <PageHeader title={ALGORITHMS_PROBLEMS.label} note={PROBLEMS_NOTE} />
      <Loaded
        of={OF.problems}
        state={listed}
        blank={PROBLEMS_NONE}
        blankWhen={(one) => one.shown === 0 && !listingView(one, filter).filtered}
      >
        {(listed) => {
          const view = listingView(listed, filter)
          const labels = techniqueLabels(view)
          return (
            <div className="space-y-stack">
              <section aria-label="Problem filters" className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="search"
                    aria-label={SEARCH_BY_TITLE}
                    placeholder={SEARCH_BY_TITLE}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    className="h-8 w-full sm:w-56"
                  />
                  <Chips
                    label="Difficulty"
                    unlabelled
                    multiple
                    counted
                    chips={view.difficulties.map((one) => ({ value: one.name, ...one, widest: one.total }))}
                    onPress={(name) => go(toggled(filter, 'difficulties', String(name)))}
                  />
                  <FilterMenu
                    label={techniqueMenuLabel(view, filter.techniques)}
                    options={view.tags.map((one) => ({ value: one.name, ...one }))}
                    counted
                    search
                    multiple
                    onPick={(name) => name !== null && go(toggled(filter, 'techniques', name))}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Chips
                    label="Status"
                    unlabelled
                    multiple
                    counted
                    chips={view.statuses.map((one) => ({ value: one.name, ...one, widest: one.total, label: STATUS_LABELS[one.name] }))}
                    onPress={(name) => go(toggled(filter, 'statuses', String(name)))}
                  />
                  <label className="flex items-center gap-2 text-meta">
                    <Switch checked={filter.every} onCheckedChange={(every) => go({ ...filter, every }, true)} />
                    {SHOW_EVERY_TECHNIQUE}
                  </label>
                </div>
              </section>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-meta font-medium tabular-nums">{problemsCount(view.shown)}</p>
                {view.filtered && (
                  <Button
                    variant="ghost"
                    size="compact"
                    onClick={() => {
                      setTyped('')
                      go(cleared(filter))
                    }}
                  >
                    {CLEAR_THE_FILTERS}
                  </Button>
                )}
                {view.pickable > 0 && (
                  <Button variant="outline" size="compact" className="ml-auto" onClick={() => void openRandom(view.drilled)}>
                    {OPEN_RANDOM_PROBLEM}
                  </Button>
                )}
              </div>

              {view.shown === 0 ? (
                <p className="text-meta text-muted-foreground">{PROBLEMS_NONE_MATCH}</p>
              ) : (
                <>
                  <ListedProblems
                    rows={view.rows.map((one) => listingRow(one, filter.every, labels))}
                    to={(id) => opened(id, view.drilled)}
                  />
                  <Pager page={view.page} pages={view.pages} onPage={(page) => go({ ...filter, page })} />
                </>
              )}
            </div>
          )
        }}
      </Loaded>
    </section>
  )
}
