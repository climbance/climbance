import {
  BACK_KNOWLEDGE, QUIZ_YOURSELF, moduleCertLink, dueCount, foundationsProgress,
  knowledgeModuleSlug, MODULE_GROUPS_TAB, MODULE_MISSING, INCLUDE_IN_DAILY_STUDY,
  moduleSummary, newRecord, nextUpView, OF, QUESTIONS_PASSED, summary,
} from '@climb/core'
import { Link, useParams, useSearchParams } from 'react-router'

import { GraphViewSwitch } from '@/components/GraphViewSwitch'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { Panel, Stat, Stats } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { Button } from '@/components/ui/button'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { ModuleMap } from '@/knowledge/ModuleMap'
import { ModuleTopics } from '@/knowledge/ModuleTopics'
import { certificationsPath, examPath, modulePath } from '@/knowledge/paths'
import { StudyLink } from '@/knowledge/StudyLink'

export function ModulePage() {
  const { module: segment = '' } = useParams()
  const module = knowledgeModuleSlug(segment)
  const [params] = useSearchParams()
  const fromBoard = params.get('from') === 'board'
  const listTo = modulePath(module, fromBoard ? 'board' : undefined)
  const graphTo = listTo + (fromBoard ? '&' : '?') + 'tab=map'
  const graph = params.get('tab') === 'map'
  const k = useKnowledge()
  const { board, now, certExams } = useLearner()
  const b = board(module)
  const c = b?.courses[0]
  return (
    <section className="space-y-section">
      <div className="flex flex-wrap items-center justify-between gap-x-stack gap-y-2">
        <PageHeader breadcrumbs={[fromBoard ? { href: '/algorithms', label: 'Algorithms overview' } : { href: '/knowledge', label: BACK_KNOWLEDGE }]}
          title={c?.title ?? module} />
        {c && <GraphViewSwitch label="Module view" listLabel={MODULE_GROUPS_TAB} listTo={listTo} graphTo={graphTo} graph={graph} />}
      </div>
      <Loaded of={OF.module} state={loadedFrom(k, b ? { b, c } : undefined)}
        blank={MODULE_MISSING} blankWhen={(page) => !page.c}>
        {({ b, c }) => {
          if (!c) return null
          const progress = foundationsProgress(b, c)
          const certLink = moduleCertLink(b, c, certExams)
          const due = dueCount(b, now)
          const scope = { course: module, topic: null, sub: null }
          const retention = summary(b, now)
          return (
            <>
              <Rail>
                <Panel>
                  <Stats>
                    <Stat value={`${progress.passed} of ${progress.total}`} label={progress.total === 1 ? 'question passed' : QUESTIONS_PASSED} />
                    {due > 0 && <Stat value={due} label="due for review" />}
                  </Stats>
                  <ProgressBar value={progress.passed} total={progress.total} label={QUESTIONS_PASSED} />
                  {certLink && <Link to={certificationsPath(module, certLink.open)}
                    className="block w-fit text-meta font-semibold text-primary underline-offset-4 hover:underline">{certLink.label}</Link>}
                  <p className="font-semibold">{nextUpView(b, c).title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StudyLink scope={scope} title={c.title} />
                    <Button asChild variant="outline"><Link to={examPath(module)}>{QUIZ_YOURSELF}</Link></Button>
                  </div>
                  {(retention.weak > 0 || retention.soon > 0 || retention.retained > 0) && (
                    <p className="text-meta text-muted-foreground">{moduleSummary(retention)}</p>
                  )}
                </Panel>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!c.paused}
                  onClick={() => void k.add('status', newRecord.status(module, c.paused ? 'active' : 'paused'))}
                  className="group flex min-h-12 w-full items-center justify-between gap-3 rounded-lg text-left text-meta font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {INCLUDE_IN_DAILY_STUDY}
                  <span aria-hidden="true" className="flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-input bg-muted px-0.5 group-aria-checked:border-primary group-aria-checked:bg-primary">
                    <span className="size-4 rounded-full bg-muted-foreground motion-safe:transition-transform group-aria-checked:translate-x-5 group-aria-checked:bg-primary-foreground" />
                  </span>
                </button>
              </Rail>
              {graph ? (
                <ModuleMap key={module} c={c} b={b} />
              ) : (
                <ModuleTopics key={module} c={c} b={b} fromBoard={fromBoard} />
              )}
            </>
          )
        }}
      </Loaded>
    </section>
  )
}
