import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import {
  AI_BROWSE,
  AI_COURSE,
  AI_DRILLS_NOTE,
  AI_ENGINEERING_FUNDAMENTALS,
  AI_ENGINEERING_MENU,
  AI_HOLDING,
  AI_REVIEW_SCOPE,
  AI_TASKS_NOTE,
  AI_TASKS_WAIT_MS,
  OFFERS_HEADING,
  SECTION_AI_ENGINEERING,
  aiBrowse,
  aiChooseNow,
  aiKnowledge,
  aiListNow,
  aiOverview,
  aiTaskPath,
  moduleRows,
  newRecord,
  type AIAct,
  type AIHero,
  type AIOffer,
  type SessionRecord,
} from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { PageHeader } from '@/components/PageHeader'
import { Hero } from '@/components/Panel'
import { PickPanel, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { linesOf, useKnowledge } from '@/knowledge/context'
import { studyPath } from '@/knowledge/filtered'
import { useLearner } from '@/knowledge/learner'
import { ModuleRow } from '@/knowledge/ModuleRow'
import { lessonPath } from '@/knowledge/paths'

const HERE = AI_ENGINEERING_MENU[0].href
// a queue started here ends back here: `web-app/pages/practice/ai-overview/`
const FROM_HERE = { studyOrigin: HERE }

function actPath(act: AIAct): string {
  if (act.kind === 'review') return studyPath(AI_REVIEW_SCOPE)
  if (act.kind === 'task') return aiTaskPath(act.task)
  if (act.kind === 'lesson') return lessonPath(AI_COURSE, act.lesson)
  if (act.kind === 'drills') return AI_ENGINEERING_MENU[2].href
  return studyPath({ course: AI_COURSE })
}

// chosen once a visit, and kept: `web-app/pages/practice/ai-overview/`
function useOverview() {
  const k = useKnowledge()
  const { board, newLimit, now } = useLearner()
  const listed = useLoaded((signal) => api.GET('/api/ai-tasks', { signal }), 'ai-tasks')
  const [waitedMs, setWaitedMs] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const tick = setTimeout(() => setWaitedMs(Date.now() - started), AI_TASKS_WAIT_MS)
    return () => clearTimeout(tick)
  }, [])
  const sessions = useMemo(() => linesOf<SessionRecord>(k.records, 'session'), [k.records])
  const knowledge = useMemo(
    () => (k.ready ? aiKnowledge(board, newLimit, now, sessions) : null),
    [k.ready, board, newLimit, now, sessions],
  )
  const settled = listed.data !== undefined || listed.error !== undefined ? 'settled' : 'loading'
  const waiting = { knowledge, tasks: settled, waitedMs } as const
  const tasks = listed.data ?? null

  const [hero, setHero] = useState<AIHero | null>(null)
  const [below, setBelow] = useState<{
    then: AIOffer[]
    browse: ReturnType<typeof aiBrowse>
  } | null>(null)
  // set while rendering, as React derives state from a change: an effect would
  // draw one frame with the space still held
  if (knowledge && !hero && aiChooseNow(waiting)) setHero(aiOverview(knowledge, tasks).hero)
  if (knowledge && !below && aiListNow(waiting))
    setBelow({ then: aiOverview(knowledge, tasks).then, browse: aiBrowse(knowledge, tasks) })
  return { hero, below }
}

export function AIOverviewPage() {
  const { hero, below } = useOverview()
  const { board, now } = useLearner()
  const fundamentals = useMemo(() => {
    const all = board(null)
    return all && moduleRows(all, now).find((row) => row.c.slug === AI_COURSE)
  }, [board, now])
  return (
    <section className="space-y-section">
      <PageHeader title={SECTION_AI_ENGINEERING} />
      {hero ? <OverviewHero hero={hero} /> : <HeroHeld />}
      {below && (
        <>
          {below.then.length > 0 && (
            <section className="space-y-stack">
              <SectionHeading title={OFFERS_HEADING} count={below.then.length} />
              <PickPanel>
                {below.then.map((offer) => (
                  <PickRow
                    key={actPath(offer.act)}
                    to={actPath(offer.act)}
                    title={offer.title}
                    note={offer.note ?? undefined}
                    stats={[]}
                  />
                ))}
              </PickPanel>
            </section>
          )}
          <section className="space-y-stack">
            <SectionHeading title={AI_BROWSE} />
            <PickPanel>
              <PickRow
                to={AI_ENGINEERING_MENU[1].href}
                title={AI_ENGINEERING_MENU[1].label}
                note={AI_TASKS_NOTE}
                stats={below.browse.tasks ?? []}
              />
              <PickRow
                to={AI_ENGINEERING_MENU[2].href}
                title={AI_ENGINEERING_MENU[2].label}
                note={AI_DRILLS_NOTE}
                stats={below.browse.drills ?? []}
              />
              {fundamentals && (
                <ModuleRow
                  row={{
                    ...fundamentals,
                    c: { ...fundamentals.c, title: AI_ENGINEERING_FUNDAMENTALS },
                  }}
                />
              )}
            </PickPanel>
          </section>
        </>
      )}
    </section>
  )
}

// the hero's space, held on the wash while the act is chosen, so the hero
// lands without moving what is under it
function HeroHeld() {
  return (
    <div role="status" aria-busy="true" className="min-h-60 rounded-lg bg-brand-wash">
      <span className="sr-only">{AI_HOLDING}</span>
    </div>
  )
}

function OverviewHero({ hero }: { hero: AIHero }) {
  const k = useKnowledge()
  const navigate = useNavigate()
  const variant = hero.tonal ? 'secondary' : 'default'
  if (hero.act.kind === 'raise') {
    const raise = async () => {
      await k.add('raise', newRecord.raise())
      navigate(studyPath({ course: AI_COURSE }), { state: FROM_HERE })
    }
    return (
      <Hero label={hero.eyebrow} title={hero.title} note={hero.note}>
        <Button size="lg" variant={variant} onClick={() => void raise()}>
          {hero.label}
        </Button>
      </Hero>
    )
  }
  return (
    <Hero label={hero.eyebrow} title={hero.title} note={hero.note}>
      <Button asChild size="lg" variant={variant}>
        <Link to={actPath(hero.act)} state={FROM_HERE}>
          {hero.label}
        </Link>
      </Button>
    </Hero>
  )
}
