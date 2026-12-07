import {
  BACK_KNOWLEDGE, DAILY_STUDY_LINE, DUE_FOR_REVIEW, TAKE_A_TEST, moduleCertLink, dueCount, foundationsProgress,
  knowledgeModuleSlug, MODULE_GROUPS_TAB, MODULE_MISSING, INCLUDE_IN_DAILY_STUDY, NEXT_HEAD,
  newRecord, nextUpView, OF, QUESTIONS_PASSED, QUESTIONS_PASSED_ONE, STUDY_OR_TEST, subTitle,
} from '@climb/core'
import { Link, useParams, useSearchParams } from 'react-router'

import { GraphViewSwitch } from '@/components/GraphViewSwitch'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { Panel, Stat } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { ModuleMap } from '@/knowledge/ModuleMap'
import { ModuleTopics } from '@/knowledge/ModuleTopics'
import { certificationsPath, examPath, modulePath, subtopicPath } from '@/knowledge/paths'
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
          const next = b.nextUp(c)
          return (
            <>
              {/* top to bottom as `web-app/pages/knowledge/module/` gives the panel */}
              <Rail>
                <Panel>
                  <Stat value={`${progress.passed} of ${progress.total}`} label={progress.total === 1 ? QUESTIONS_PASSED_ONE : QUESTIONS_PASSED} />
                  <ProgressBar value={progress.passed} total={progress.total} label={QUESTIONS_PASSED} />
                  <dl className="space-y-2 text-meta">
                    {due > 0 && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{DUE_FOR_REVIEW}</dt>
                        <dd className="font-semibold tabular-nums">{due}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">{NEXT_HEAD}</dt>
                      <dd className="text-right font-semibold">
                        {next ? (
                          <Link to={subtopicPath(module, next.group.sub)} className="underline-offset-4 hover:underline">
                            {subTitle(c, next.group.sub)}
                          </Link>
                        ) : (
                          nextUpView(b, c).title
                        )}
                      </dd>
                    </div>
                  </dl>
                  {certLink && (
                    <Button asChild variant="ghost" className="w-fit">
                      <Link to={certificationsPath(module, certLink.open)}>{certLink.label}</Link>
                    </Button>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <StudyLink scope={scope} title={c.title} />
                    <Button asChild variant="outline"><Link to={examPath(module)}>{TAKE_A_TEST}</Link></Button>
                  </div>
                  <p className="text-meta text-muted-foreground">{STUDY_OR_TEST}</p>
                  <div className="space-y-1 border-t pt-3">
                    <label className="flex min-h-12 w-full items-center justify-between gap-3 text-meta font-medium">
                      {INCLUDE_IN_DAILY_STUDY}
                      <Switch
                        checked={!c.paused}
                        onCheckedChange={(on) => void k.add('status', newRecord.status(module, on ? 'active' : 'paused'))}
                      />
                    </label>
                    <p className="text-meta text-muted-foreground">{DAILY_STUDY_LINE}</p>
                  </div>
                </Panel>
              </Rail>
              {graph ? (
                <ModuleMap key={module} c={c} b={b} />
              ) : (
                <ModuleTopics key={module} c={c} b={b} now={now} fromBoard={fromBoard} />
              )}
            </>
          )
        }}
      </Loaded>
    </section>
  )
}
