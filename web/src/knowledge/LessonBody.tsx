import { BookCheck, BookX } from 'lucide-react'

import {
  aboutMinutes, LESSON_MARK_READ, LESSON_MARK_UNREAD, LESSON_NEXT, LESSON_NO_TEXT, LESSON_RELATED,
  lessonMinutes, lessonsAround, newRecord, type Course, type Lesson,
} from '@climb/core'

import { PickPanel, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { useKnowledge } from '@/knowledge/context'
import { LessonText } from '@/knowledge/LessonText'

// a lesson read over a running queue: its text, the mark, and the lessons
// around it, each opened in place, since leaving the page would end the queue
export function LessonBody({ c, x, body, read, onLesson, onDone }: {
  c: Course
  x: Lesson
  body: string
  read: boolean
  onLesson: (slug: string, part?: string) => void
  onDone: () => void
}) {
  const k = useKnowledge()
  const { next, related } = lessonsAround(c, x.slug)
  return (
    <>
      {body ? <LessonText module={c.slug} text={body} onLesson={onLesson} />
        : <p className="text-meta text-muted-foreground">{LESSON_NO_TEXT}</p>}
      <Button variant={read ? 'outline' : 'default'} onClick={() => {
        void k.add('lesson', newRecord.lesson(c.slug, x.slug, read ? 'undone' : 'done'))
        if (!read) onDone()
      }}>
        {read ? <BookX /> : <BookCheck />}
        {read ? LESSON_MARK_UNREAD : LESSON_MARK_READ}
      </Button>
      {[{ title: LESSON_NEXT, items: next }, { title: LESSON_RELATED, items: related }].map(({ title, items }) =>
        items.length > 0 && (
          <section key={title} className="space-y-stack">
            <SectionHeading title={title} count={items.length} />
            <PickPanel>
              {items.map((y) => (
                <PickRow key={y.slug} title={y.title} onOpen={() => onLesson(y.slug)}
                  stats={lessonMinutes(c, y) ? [{ label: '', value: aboutMinutes(lessonMinutes(c, y)) }] : []} />
              ))}
            </PickPanel>
          </section>
        ),
      )}
    </>
  )
}
