import { BookOpen, Check, X } from 'lucide-react'
import { Link } from 'react-router'

import {
  FEEDBACK_ACCEPTED,
  FEEDBACK_CORRECT,
  FEEDBACK_YOURS,
  READ_THE_LESSON,
  type FeedbackLesson,
  type FeedbackView,
} from '@climb/core'

import { Diagram } from '@/components/Diagram'
import { Inline } from '@/components/Inline'
import { Markdown } from '@/components/Markdown'
import { optionMarkText, optionTile } from '@/components/optionTile'
import { Panel } from '@/components/Panel'
import { PlainCode } from '@/components/PythonCode'
import { SectionHeading } from '@/components/SectionHeading'
import { Button } from '@/components/ui/button'
import { lessonPath } from '@/knowledge/paths'
import { cn } from '@/lib/utils'

// an answered question's feedback, one layout for the queue and a test's
// missed review: `web-app/pages/knowledge/queue/`
export function Feedback({
  view,
  onLesson,
}: {
  view: FeedbackView
  // opens a lesson over the running queue or test, which following its link would end
  onLesson?: (course: string, slug: string, anchor: string) => void
}) {
  return (
    <div className="space-y-section">
      {view.options.length > 0 && (
        <ol className="space-y-2">
          {view.options.map((o) => (
            // the mark sits beside the option's first line, and what explains it takes the tile's full width
            <li key={o.n} className={cn(optionTile(false, false, o.tone ?? undefined), 'flex-col gap-2')}>
              <div className="flex items-start gap-3">
                <OptionKey n={o.n} />
                <p className="min-w-0 flex-1 self-center whitespace-pre-wrap">
                  <Inline text={o.text} />
                </p>
                {o.tone && <Mark tone={o.tone} label={o.label} />}
              </div>
              {(o.why || o.mistake) && (
                <div className="space-y-1">
                  {o.why && (
                    <p className="text-meta whitespace-pre-wrap text-muted-foreground">
                      <Inline text={o.why} />
                    </p>
                  )}
                  {o.mistake && (
                    <p className="text-meta whitespace-pre-wrap">
                      <Inline text={o.mistake} />
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {view.reply && (
        <div className="space-y-2">
          <div className={cn(optionTile(false, false, view.reply.correct ? 'passed' : 'wrong'), 'items-start')}>
            <span className="min-w-0 flex-1 font-mono">{view.reply.you}</span>
            <Mark tone={view.reply.correct ? 'passed' : 'wrong'} label={view.reply.correct ? FEEDBACK_CORRECT : FEEDBACK_YOURS} />
          </div>
          <p className="text-meta text-muted-foreground">
            {FEEDBACK_ACCEPTED}: <span className="font-mono">{view.reply.accepted}</span>
          </p>
        </div>
      )}
      {view.rows.length > 0 && (
        <ul className="space-y-2">
          {view.rows.map((row) => (
            <li key={row.key} className={cn(optionTile(false, false, row.yours ? 'wrong' : undefined), 'block')}>
              <p className="whitespace-pre-wrap">
                <span className={row.ok ? 'text-verdict-passed' : 'text-verdict-wrong'}>{row.mark} </span>
                <Inline text={row.label} />
              </p>
              {row.note && (
                <p className="text-meta whitespace-pre-wrap text-muted-foreground">
                  <Inline text={row.note} />
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {view.explain && (
        <p className="whitespace-pre-wrap">
          <Inline text={view.explain} />
        </p>
      )}
      {view.note && <p className="text-meta text-muted-foreground">{view.note}</p>}
      <FeedbackSections view={view} />
      {view.lessons.map((x) => (
        <LessonPanel key={x.slug} lesson={x} onLesson={onLesson} />
      ))}
    </div>
  )
}

/** The detail under the options: how it works, the drawings, and the other mistakes. */
export function FeedbackSections({ view }: { view: Pick<FeedbackView, 'sections' | 'mistakes' | 'mistakesTitle'> }) {
  return (
    <>
      {view.sections.map((x) => (
        <section key={x.title} className="space-y-1">
          <SectionHeading sub title={x.title} />
          {'mermaid' in x ? (
            <Diagram source={x.mermaid} />
          ) : 'table' in x ? (
            <Markdown>{x.table}</Markdown>
          ) : 'code' in x ? (
            <PlainCode wrap={x.wrap}>{x.code}</PlainCode>
          ) : 'items' in x ? null : (
            <p className="whitespace-pre-wrap">
              <Inline text={x.text} />
            </p>
          )}
        </section>
      ))}
      {view.mistakes.length > 0 && (
        <section className="space-y-1">
          <SectionHeading sub title={view.mistakesTitle} />
          <ul className="list-disc space-y-1 pl-5">
            {view.mistakes.map((m) => (
              <li key={m} className="whitespace-pre-wrap">
                <Inline text={m} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export function LessonPanel({
  lesson,
  onLesson,
}: {
  lesson: FeedbackLesson
  onLesson?: (course: string, slug: string, anchor: string) => void
}) {
  return (
    <Panel className="flex flex-wrap items-center gap-x-4 gap-y-3 space-y-0 bg-background">
      <BookOpen aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{lesson.title}</p>
        <p className="text-meta text-muted-foreground">{lesson.note}</p>
      </div>
      {onLesson ? (
        <Button variant="outline" onClick={() => onLesson(lesson.course, lesson.slug, lesson.anchor)}>
          {READ_THE_LESSON}
        </Button>
      ) : (
        <Button variant="outline" asChild>
          <Link to={lessonPath(lesson.course, lesson.slug, lesson.anchor)}>{READ_THE_LESSON}</Link>
        </Button>
      )}
    </Panel>
  )
}

// an option's number, as the digit key that picks it
export function OptionKey({ n, on = false }: { n: number; on?: boolean }) {
  return (
    <span
      className={cn(
        'grid size-7 shrink-0 place-items-center rounded-md bg-muted text-meta font-semibold tabular-nums',
        on && 'bg-primary text-primary-foreground',
      )}
    >
      {n}
    </span>
  )
}

function Mark({ tone, label }: { tone: 'passed' | 'wrong'; label: string }) {
  return (
    <span className={cn(optionMarkText(tone), 'flex min-h-7 shrink-0 items-center gap-1')}>
      {tone === 'passed' ? <Check aria-hidden size={16} /> : <X aria-hidden size={16} />}
      {label}
    </span>
  )
}
