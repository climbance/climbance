import {
  BACK_KNOWLEDGE, CERT_TAKE_EXAM, moduleCertLink, dueCount, foundationsProgress,
  knowledgeModuleSlug, MODULE_GROUPS_TAB, MODULE_MISSING, MODULE_PAUSE,
  MODULE_RESUME, moduleSummary, newRecord, nextUpView, OF, PAUSED, QUESTIONS_PASSED, summary,
} from '@climb/core'
import { MoreHorizontal } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'

import { GraphViewSwitch } from '@/components/GraphViewSwitch'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { Panel, Stat, Stats } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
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
                    <Stat value={`${progress.passed}/${progress.total}`} label={QUESTIONS_PASSED} />
                    {due > 0 && <Stat value={due} label="due for review" />}
                  </Stats>
                  <ProgressBar value={progress.passed} total={progress.total} label={QUESTIONS_PASSED} />
                  {certLink && <Link to={certificationsPath(module, certLink.open)}
                    className="block w-fit text-meta font-semibold text-primary underline-offset-4 hover:underline">{certLink.label}</Link>}
                  <p className="font-semibold">{nextUpView(b, c).title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StudyLink scope={scope} title={c.title} />
                    <Button asChild variant="outline"><Link to={examPath(module)}>{CERT_TAKE_EXAM}</Link></Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {c.paused ? (
                      <>
                        <span className="text-meta">{PAUSED}</span>
                        <Button size="sm" variant="outline" onClick={() => void k.add('status', newRecord.status(module, 'active'))}>
                          {MODULE_RESUME}
                        </Button>
                      </>
                    ) : (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Module options"><MoreHorizontal /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => void k.add('status', newRecord.status(module, 'paused'))}>
                            {MODULE_PAUSE}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                  {(retention.weak > 0 || retention.soon > 0 || retention.retained > 0) && (
                    <p className="text-meta text-muted-foreground">{moduleSummary(retention)}</p>
                  )}
                </Panel>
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
