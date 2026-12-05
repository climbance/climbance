import {
  clearFilters,
  listingHeading,
  listingQuery,
  listingView,
  NO_FILTER,
  PROBLEMS_NONE,
  PROBLEMS_NONE_MATCH,
  PROBLEMS_NOTE,
  ALGORITHMS_PROBLEMS,
  toggled,
  type ListingFilter,
  OF,
  PROBLEM_TABLE_HEADS,
} from '@climb/core'
import { useSearchParams } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { Pager } from '@/components/Pager'
import { Panel, Stat } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { SectionHeading } from '@/components/SectionHeading'
import { TechniqueFilter } from '@/components/TechniqueFilter'
import { ProblemTable } from '@/components/ProblemRow'
import { listedLine } from '@/lib/problemLines'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

// every served problem, one page at a time, where the board reaches them one
// technique at a time. The engine filters, counts and pages: `api/problems.md`
export function ProblemsPage() {
  // the filters and the page in the URL, so a filtered listing is a link the user can keep
  const [search, setSearch] = useSearchParams()
  const filter: ListingFilter = {
    techniques: search.getAll('technique'),
    difficulties: search.getAll('difficulty'),
    page: Math.max(1, Number(search.get('page') ?? 1) || 1),
  }
  // a new filter keeps the last page shown until its own arrives
  const listed = useLoaded(
    (signal) => api.GET('/api/problems', { signal, params: { query: listingQuery(filter) } }),
    'problems',
    search.toString(),
  )
  const progress = listed.data?.progress

  function go(next: ListingFilter) {
    const params = new URLSearchParams()
    for (const one of next.techniques) params.append('technique', one)
    for (const one of next.difficulties) params.append('difficulty', one)
    if (next.page > 1) params.set('page', String(next.page))
    setSearch(params)
  }

  return (
    <section className="space-y-section">
      <PageHeader title={ALGORITHMS_PROBLEMS.label} note={PROBLEMS_NOTE} />
      {progress && (
        <Rail>
          <Panel>
            <h2 className="font-semibold">Your problem progress</h2>
            <Stat value={`${progress.solved} / ${progress.total}`} label="Problems solved" />
            {progress.total > 0 && (
              <ProgressBar value={progress.solved} total={progress.total} label="Problems solved" />
            )}
            <dl className="space-y-2 border-t pt-3 text-meta">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Attempted, unsolved</dt>
                <dd className="font-semibold tabular-nums">{progress.attempted - progress.solved}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Unattempted</dt>
                <dd className="font-semibold tabular-nums">{progress.total - progress.attempted}</dd>
              </div>
            </dl>
          </Panel>
        </Rail>
      )}
      <Loaded
        of={OF.problems}
        state={listed}
        blank={PROBLEMS_NONE}
        blankWhen={(one) => one.shown === 0 && !listingView(one, filter).filtered}
      >
        {(listed) => {
          const view = listingView(listed, filter)
          return (
            <div className="space-y-section">
              <section aria-label="Problem filters" className="flex flex-wrap items-center gap-2">
                <ToggleGroup
                  type="multiple"
                  variant="outline"
                  size="sm"
                  aria-label="Difficulty"
                  className="flex-wrap"
                  value={filter.difficulties}
                >
                  {view.difficulties.map(({ name, count }) => (
                    <ToggleGroupItem
                      key={name}
                      value={name}
                      onClick={() => go(toggled(filter, 'difficulties', name))}
                    >
                      <span className="capitalize">{name}</span>
                      <span className="min-w-[2ch] text-right text-muted-foreground tabular-nums">{count}</span>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <TechniqueFilter
                  tags={view.tags}
                  selected={filter.techniques}
                  onToggle={(name) => go(toggled(filter, 'techniques', name))}
                />
              </section>

              <section className="space-y-stack">
                <SectionHeading
                  title={listingHeading(view.filtered)}
                  count={view.shown}
                  aside={
                    view.filtered && (
                      <button
                        type="button"
                        onClick={() => go(NO_FILTER)}
                        className="text-meta text-muted-foreground underline-offset-4 hover:underline"
                      >
                        {clearFilters(filter)}
                      </button>
                    )
                  }
                />
                {view.shown === 0 ? (
                  <p className="text-meta text-muted-foreground">{PROBLEMS_NONE_MATCH}</p>
                ) : (
                  <>
                    <ProblemTable
                      heads={[PROBLEM_TABLE_HEADS.techniques]}
                      // the one tag the listing is filtered to is the technique
                      // the claim then ticks, as a pick from the board ticks its own
                      rows={view.rows.map((one) =>
                        listedLine(
                          one,
                          new URLSearchParams(
                            view.drilled === null
                              ? { from: 'problems' }
                              : { from: 'problems', technique: view.drilled },
                          ),
                        ),
                      )}
                    />
                    <Pager
                      page={view.page}
                      pages={view.pages}
                      onPage={(page) => go({ ...filter, page })}
                    />
                  </>
                )}
              </section>
            </div>
          )
        }}
      </Loaded>
    </section>
  )
}
