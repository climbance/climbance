import { Check } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'

import {
  aboutMinutes,
  BACK_KNOWLEDGE,
  DUE_FOR_REVIEW,
  knowledgeModuleSlug,
  LESSON_IS_READ,
  LESSON_MARK_READ,
  LESSON_MARK_UNREAD,
  LESSON_NO_TEXT,
  lessonAnchor,
  lessonLanding,
  minutesRead,
  newRecord,
  NEXT_SUBTOPIC,
  NO_LESSON,
  OF,
  pageLessons,
  PREVIOUS_SUBTOPIC,
  QUESTIONS_PASSED,
  QUESTIONS_PASSED_ONE,
  subNeighbours,
  SUBTOPIC_CARDS,
  SUBTOPIC_MISSING,
  subTitle,
  subtopicCards,
  subtopicView,
  topicTitle,
  type Course,
  type PageLesson,
} from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardList } from '@/components/CardList'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { Panel, Stat } from '@/components/Panel'
import { ProgressBar } from '@/components/ProgressBar'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { LessonText } from '@/knowledge/LessonText'
import { modulePath, subtopicPath } from '@/knowledge/paths'
import { StudyLink } from '@/knowledge/StudyLink'
import { catalogueEntries, catalogueNames } from '@/lib/cardCatalogue'
import { cn } from '@/lib/utils'

// a subtopic's page, where its lessons are read: `web-app/pages/knowledge/subtopic/`
export function SubtopicPage() {
  const { module: segment = '', sub = '' } = useParams()
  const [params] = useSearchParams()
  const fromBoard = params.get('from') === 'board'
  const { hash } = useLocation()
  const k = useKnowledge()
  const { catalog, board, now } = useLearner()
  const module = knowledgeModuleSlug(segment, catalog?.courses)
  // the cards add to the page, so a failed list reads as none
  const listed = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')
  const [shown] = useState(() => Date.now())
  const page = useMemo(() => {
    const c = catalog?.courses.find((one) => one.slug === module)
    const b = board(null)
    if (!catalog || !b) return undefined
    return { c, view: c ? subtopicView(b, c, sub) : null, b }
  }, [catalog, board, module, sub])
  const c = page?.c
  const view = page?.view

  // a lesson link lands here at its lesson or section, once the text is laid out
  useEffect(() => {
    if (hash && view) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
  }, [hash, view])

  const to = (path: string) => path + (fromBoard ? '?from=board' : '')
  return (
    <section className="space-y-section">
      <PageHeader
        breadcrumbs={[
          fromBoard ? { href: '/algorithms', label: 'Algorithms overview' } : { href: '/knowledge', label: BACK_KNOWLEDGE },
          { href: to(modulePath(module)), label: c?.title ?? module },
          ...(c && view ? [{ href: `${to(modulePath(module))}#${view.topic}`, label: topicTitle(c, view.topic) }] : []),
        ]}
        title={view?.title ?? sub}
      />
      <Loaded of={OF.subtopic} state={loadedFrom(k, page)} blank={SUBTOPIC_MISSING} blankWhen={(one) => !one.view}>
        {({ c, view, b }) => {
          if (!c || !view) return null
          const lessons = pageLessons(b, c, sub)
          const catalogue = catalogueEntries(listed.data ?? [], shown)
          const cards = subtopicCards(c, sub, catalogue)
          const { passed, total } = view.progress
          const due = b.questions().filter((q) => q.course === c.slug && q.sub === sub && b.toReview(q, now)).length
          const around = subNeighbours(c, sub)
          return (
            <div className="space-y-section">
              {/* before the lessons, so a phone reads the title, the panel, then the lessons */}
              <Rail>
                <Panel>
                  <Stat value={`${passed} of ${total}`} label={total === 1 ? QUESTIONS_PASSED_ONE : QUESTIONS_PASSED} />
                  <ProgressBar value={passed} total={total} label={QUESTIONS_PASSED} />
                  {due > 0 && (
                    <div className="flex justify-between gap-2 text-meta">
                      <span className="text-muted-foreground">{DUE_FOR_REVIEW}</span>
                      <span className="font-semibold tabular-nums">{due}</span>
                    </div>
                  )}
                  <StudyLink primary scope={{ course: c.slug, topic: view.topic, sub }} title={view.title} />
                  {lessons.length > 1 && <LessonList lessons={lessons} />}
                  {/* beside the lessons on a wide screen; at the page's end on a narrow one */}
                  <Around c={c} prev={around.prev} next={around.next} to={to} className="hidden frame:block" />
                </Panel>
              </Rail>
              {lessons.length ? (
                lessons.map((x, i) => <InlineLesson key={x.slug} c={c} x={x} after={i > 0} />)
              ) : (
                <p className="text-meta text-muted-foreground">{NO_LESSON}</p>
              )}
              {cards.length > 0 && (
                <section className="space-y-stack">
                  <SectionHeading title={SUBTOPIC_CARDS} count={cards.length} />
                  <CardList cards={cards} names={catalogueNames(catalogue)} />
                </section>
              )}
              <Around c={c} prev={around.prev} next={around.next} to={to} className="frame:hidden" />
            </div>
          )
        }}
      </Loaded>
    </section>
  )
}

// one lesson in the page's flow: its title and minutes, its text, and the mark
// at its end. A lone lesson named as its subtopic is reads under the page's title
function InlineLesson({ c, x, after }: { c: Course; x: PageLesson; after: boolean }) {
  const k = useKnowledge()
  const mark = (status: 'done' | 'undone') => void k.add('lesson', newRecord.lesson(c.slug, x.slug, status))
  return (
    <section id={lessonAnchor(x.slug)} tabIndex={-1}
      className={cn('scroll-mt-20 space-y-stack', after && 'border-t pt-section')}>
      {x.heading ? (
        <div className="space-y-1">
          <h2 className="text-headline">{x.title}</h2>
          {x.minutes > 0 && <p className="text-meta text-muted-foreground">{aboutMinutes(x.minutes)}</p>}
        </div>
      ) : (
        x.minutes > 0 && <p className="text-meta text-muted-foreground">{minutesRead(x.minutes)}</p>
      )}
      {x.body ? (
        <LessonText module={c.slug} text={x.body} under={x.heading} />
      ) : (
        <p className="text-meta text-muted-foreground">{LESSON_NO_TEXT}</p>
      )}
      {/* read marks order the queue, so a mark pressed by mistake is undone here */}
      <div className="flex items-center gap-stack pt-stack">
        {x.read ? (
          <>
            <p className="flex items-center gap-1.5 text-meta font-medium text-muted-foreground">
              <Check aria-hidden className="size-4" />
              {LESSON_IS_READ}
            </p>
            <Button variant="ghost" size="compact" className="text-muted-foreground" onClick={() => mark('undone')}>
              {LESSON_MARK_UNREAD}
            </Button>
          </>
        ) : (
          <Button variant="outline" size="compact" onClick={() => mark('done')}>
            {LESSON_MARK_READ}
          </Button>
        )}
      </div>
    </section>
  )
}

// two or more lessons: each scrolls to its place, with its read mark or minutes
function LessonList({ lessons }: { lessons: PageLesson[] }) {
  return (
    <ul className="space-y-2 border-t pt-3 text-meta">
      {lessons.map((x) => (
        <li key={x.slug} className="flex items-baseline justify-between gap-3">
          <a href={`#${lessonAnchor(x.slug)}`} className="font-medium underline-offset-4 hover:underline">
            {x.title}
          </a>
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            {x.read ? (
              <>
                <Check aria-hidden className="size-4" />
                {LESSON_IS_READ}
              </>
            ) : (
              x.minutes > 0 && aboutMinutes(x.minutes)
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Around({ c, prev, next, to, className }: {
  c: Course
  prev: string | null
  next: string | null
  to: (path: string) => string
  className: string
}) {
  if (!prev && !next) return null
  const one = (label: string, sub: string) => (
    <Link to={to(subtopicPath(c.slug, sub))} className="group block">
      <span className="block text-meta text-muted-foreground">{label}</span>
      <span className="font-medium underline-offset-4 group-hover:underline">{subTitle(c, sub)}</span>
    </Link>
  )
  return (
    <nav aria-label="Subtopics" className={cn('space-y-3 border-t pt-3', className)}>
      {prev && one(PREVIOUS_SUBTOPIC, prev)}
      {next && one(NEXT_SUBTOPIC, next)}
    </nav>
  )
}

// the lesson page's old route: the lesson's subtopic, at the lesson or the section a link names
export function LessonLanding() {
  const { module: segment = '', lesson = '' } = useParams()
  const { hash } = useLocation()
  const k = useKnowledge()
  const { catalog } = useLearner()
  const module = knowledgeModuleSlug(segment, catalog?.courses)
  if (!k.ready || !catalog) return null
  const c = catalog.courses.find((one) => one.slug === module)
  const landing = c && lessonLanding(c, lesson, decodeURIComponent(hash.slice(1)))
  if (!landing) return <Navigate to={modulePath(module)} replace />
  return <Navigate to={`${subtopicPath(module, landing.sub)}#${landing.hash}`} replace />
}
