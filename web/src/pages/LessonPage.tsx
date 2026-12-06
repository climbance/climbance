import { BookCheck, BookOpen, BookX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useParams } from 'react-router'

import {
  aboutMinutes, knowledgeModuleSlug, BACK_KNOWLEDGE, LESSON_MARK_READ, LESSON_MARK_UNREAD, LESSON_MISSING,
  LESSON_NEXT, LESSON_NO_TEXT, LESSON_RELATED, OF, SUBTOPIC_CARDS, lessonCards,
  lessonMinutes, lessonPage, lessonParts, lessonsAround, newRecord, subTitle,
  type Course, type Lesson,
} from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CardList } from '@/components/CardList'
import { JumpMenu } from '@/components/JumpMenu'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { PickPanel, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { LessonText } from '@/knowledge/LessonText'
import { KNOWLEDGE, lessonPath, modulePath, subtopicPath } from '@/knowledge/paths'
import { catalogueEntries, catalogueNames } from '@/lib/cardCatalogue'

export function LessonPage() {
  const { module: segment = '', lesson = '' } = useParams()
  const module = knowledgeModuleSlug(segment)
  const { hash, key } = useLocation()
  const navigate = useNavigate()
  const navigation = useNavigationType()
  const k = useKnowledge()
  const { catalog } = useLearner()
  const { c, x, body, read, title } = lessonPage(catalog, module, lesson)
  const subs = [...new Set(x?.teaches.map(([sub]) => sub))]
  const breadcrumbs = [{ href: KNOWLEDGE, label: BACK_KNOWLEDGE }]
  if (c) {
    breadcrumbs.push({ href: modulePath(c.slug), label: c.title })
    if (subs.length === 1) breadcrumbs.push({ href: subtopicPath(c.slug, subs[0]), label: subTitle(c, subs[0]) })
  }

  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
    else if (navigation !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [hash, body, lesson, navigation, k.ready])

  const minutes = c && x ? lessonMinutes(c, x) : 0
  const listed = useLoaded((signal) => api.GET('/api/cards', { signal }), 'cards')
  const [now] = useState(() => Date.now())
  return (
    <article className="space-y-section">
      <PageHeader breadcrumbs={breadcrumbs} title={title}
        note={minutes > 0 ? `${aboutMinutes(minutes)} read` : undefined} />
      <Loaded of={OF.lesson} state={loadedFrom(k, catalog ? { c, x } : undefined)}
        blank={LESSON_MISSING} blankWhen={(page) => !page.x}>
        {({ c, x }) => {
          if (!c || !x) return null
          const catalogue = catalogueEntries(listed.data ?? [], now)
          const cards = lessonCards(c, x, catalogue)
          return (
            <div className="space-y-section">
              <LessonBody c={c} x={x} body={body} read={read}
                onDone={() => (key === 'default' ? navigate(subs.length === 1 ? subtopicPath(module, subs[0]) : modulePath(module), { replace: true }) : navigate(-1))} />
              {cards.length > 0 && (
                <section className="space-y-stack">
                  <SectionHeading title={SUBTOPIC_CARDS} count={cards.length} />
                  <CardList cards={cards} names={catalogueNames(catalogue)} />
                </section>
              )}
            </div>
          )
        }}
      </Loaded>
    </article>
  )
}

// Linked lessons open in place when the reader sits over a running queue.
export function LessonBody({ c, x, body, read, onLesson, onDone }: {
  c: Course
  x: Lesson
  body: string
  read: boolean
  onLesson?: (slug: string, part?: string) => void
  onDone: () => void
}) {
  const k = useKnowledge()
  const { next, related } = lessonsAround(c, x.slug)
  const mark = (
    <Button variant={read ? 'outline' : 'default'} onClick={() => {
      void k.add('lesson', newRecord.lesson(c.slug, x.slug, read ? 'undone' : 'done'))
      if (!read) onDone()
    }}>
      {read ? <BookX /> : <BookCheck />}
      {read ? LESSON_MARK_UNREAD : LESSON_MARK_READ}
    </Button>
  )
  return (
    <>
      {body ? (
        onLesson ? <LessonText module={c.slug} text={body} onLesson={onLesson} />
          : <LessonSections module={c.slug} text={body} />
      ) : <p className="text-meta text-muted-foreground">{LESSON_NO_TEXT}</p>}
      {onLesson ? mark : (
        <Rail>
          <Panel>
            <div className="flex items-center gap-2 text-meta text-muted-foreground">
              <BookOpen className="size-4" />
              <span>{read ? 'Read' : 'To read'}</span>
            </div>
            {mark}
          </Panel>
        </Rail>
      )}
      {[{ title: LESSON_NEXT, items: next }, { title: LESSON_RELATED, items: related }].map(({ title, items }) =>
        items.length > 0 && (
          <section key={title} className="space-y-stack">
            <SectionHeading title={title} count={items.length} />
            <PickPanel>
              {items.map((y) => onLesson ? (
                <button key={y.slug} type="button" onClick={() => onLesson(y.slug)}
                  className="block w-full px-4 py-3 text-left font-semibold hover:bg-accent hover:underline">
                  {y.title}
                </button>
              ) : (
                <PickRow key={y.slug} title={y.title} to={lessonPath(c.slug, y.slug)}
                  stats={lessonMinutes(c, y) ? [{ label: '', value: aboutMinutes(lessonMinutes(c, y)) }] : []} />
              ))}
            </PickPanel>
          </section>
        ),
      )}
    </>
  )
}

function LessonSections({ module, text }: { module: string; text: string }) {
  const parts = lessonParts(text)
  const items = parts.flatMap(({ anchor, title }) => anchor && title ? [{ id: anchor, label: title }] : [])
  return (
    <>
      {parts[0]?.title === null && <LessonText module={module} text={parts[0].text} />}
      {items.length >= 5 && <JumpMenu label="Jump to section" items={items} />}
      {parts.map((part) => part.title !== null && (
        <section key={part.anchor} className="space-y-stack">
          <h2 id={part.anchor!} tabIndex={-1} className="scroll-mt-6 text-headline">{part.title}</h2>
          <LessonText module={module} text={part.text} />
        </section>
      ))}
    </>
  )
}
