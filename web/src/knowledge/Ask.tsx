import { useEffect, useMemo, useReducer } from 'react'

import {
  block,
  choiceOrder,
  feedbackView,
  answeredRight,
  bankAnswer,
  BANK_ANSWER,
  type Course,
  type Question,
  type Result,
  ASK_ANSWER,
  ASK_SAID_ELSE,
  ASK_SAID_TRAP,
  ASK_TICK_RECALLED,
  ASK_TRAPS,
  askChoose,
  askKeys,
  askAct,
  askReducer,
  askResult,
  initialAsk,
  keyPointLabel,
  skippedResult,
  TEST_SKIP,
} from '@climb/core'

import { ArrowRight } from 'lucide-react'

import { Inline } from '@/components/Inline'
import { SectionHeading } from '@/components/SectionHeading'
import { PythonCode } from '@/components/PythonCode'
import { optionTile } from '@/components/optionTile'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Feedback, FeedbackSections, LessonPanel, OptionKey } from '@/knowledge/Feedback'
import { useLearner } from '@/knowledge/learner'
import { cn } from '@/lib/utils'

type Props = {
  q: Question
  course: Course | undefined
  head: string // the line naming where the question sits and why it is served
  onAnswered: (r: Result) => void
  onNext: () => void
  // a test shows no feedback until its end: an answer or a skip moves on at once
  exam?: { last: boolean }
  // opens an answer's lesson over the queue, which following its link would end
  onLesson?: (course: string, slug: string, anchor: string) => void
}

// one question, one act at a time: the answer, then the feedback and Next.
// `web-app/pages/knowledge/queue/`
export function Ask({ q, course, head, onAnswered, onNext, exam, onLesson }: Props) {
  // shuffled on each display, so a position carries no answer
  const order = useMemo(() => choiceOrder(q.choices.length), [q])
  // the answer's state and its one press, as core keeps them
  const [state, dispatch] = useReducer(askReducer, undefined, initialAsk)
  const { picked, text, revealed, recalled, fell, wrong, result } = state
  const multi = q.answer.length > 1
  const press = askAct(q, state, exam ?? null)
  const { catalog } = useLearner()

  // a test moves on at once; a queue shows the feedback before Next
  function act() {
    if (press.act === 'next') return onNext()
    if (press.act === 'reveal') return dispatch({ type: 'reveal' })
    if (!press.enabled) return
    const r = askResult(q, order, state)
    onAnswered(r)
    if (!exam) dispatch({ type: 'answered', result: r })
  }
  const toggle = (pos: number) => dispatch({ type: 'pick', pos, multi })

  // a digit picks an option, and Enter submits or moves on: a reader at a
  // keyboard answers faster than by pointer
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented || document.querySelector('[role="dialog"], [role="alertdialog"]') ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable=true]')) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return
      const pos = Number(event.key) - 1
      if (!result && q.format === 'choice' && pos >= 0 && pos < order.length) {
        event.preventDefault()
        toggle(pos)
      } else if (event.key === 'Enter') {
        if (event.target instanceof HTMLElement && event.target.closest('a, button:not([role=radio]):not([role=checkbox]), summary, [role=button]')) return
        event.preventDefault()
        act()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <article className="min-w-0 overflow-hidden rounded-lg bg-card">
      <div className="space-y-stack p-4 sm:p-6">
        <p className="text-meta text-muted-foreground">{head}</p>
        <h2 className="text-headline font-medium text-pretty whitespace-pre-wrap">
          <Inline text={block(q.prompt)} />
        </h2>
        {q.code && <PythonCode code={q.code} />}

        {result ? (
          <Feedback view={feedbackView(result, course, catalog?.lessonsDone)} onLesson={onLesson} />
        ) : (
          q.format === 'choice' && <Choices q={q} order={order} picked={picked} onToggle={toggle} />
        )}

        {q.format === 'short' && !result && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (press.act === 'submit') act()
            }}
          >
            <Input
              aria-label={ASK_ANSWER}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              value={text}
              onChange={(event) => dispatch({ type: 'text', text: event.target.value })}
            />
          </form>
        )}

        {q.format === 'card' && revealed && !result && (
          <div className="space-y-2">
            <p className="font-medium">{ASK_TICK_RECALLED}</p>
            {q.key.map((point, i) => (
              <Tick
                key={i}
                label={keyPointLabel(i, block(point))}
                on={recalled.has(i)}
                onFlip={() => dispatch({ type: 'recall', i })}
              />
            ))}
            {q.traps.length > 0 && <p className="pt-2 font-medium">{ASK_TRAPS}</p>}
            {q.traps.map((trap, i) => (
              <Tick
                key={i}
                label={block(trap)}
                hint={ASK_SAID_TRAP}
                on={fell.has(i)}
                onFlip={() => dispatch({ type: 'fall', i })}
              />
            ))}
            <Tick label={ASK_SAID_ELSE} on={wrong} onFlip={() => dispatch({ type: 'wrong' })} />
          </div>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-4 py-3 sm:px-6">
        {!result && q.format === 'choice' && order.length > 1 && (
          <span className="mr-auto hidden text-meta text-muted-foreground [@media(hover:hover)_and_(pointer:fine)]:inline">
            {askKeys(Math.min(9, order.length))}
          </span>
        )}
        {exam && (
          <Button variant="ghost" onClick={() => onAnswered(skippedResult(q, order))}>
            {TEST_SKIP}
          </Button>
        )}
        <Button className="min-w-24" disabled={!press.enabled} onClick={act}>
          {press.label}{press.act === 'next' && <ArrowRight aria-hidden />}
        </Button>
      </footer>
    </article>
  )
}

function Choices({
  q,
  order,
  picked,
  onToggle,
}: {
  q: Question
  order: number[]
  picked: number[]
  onToggle: (pos: number) => void
}) {
  const multi = q.answer.length > 1
  return (
    <div className="space-y-2" role={multi ? 'group' : 'radiogroup'}>
      {multi && <p className="text-meta text-muted-foreground">{askChoose(q.answer.length)}</p>}
      {order.map((i, pos) => {
        const on = picked.includes(pos)
        return (
          <button
            key={pos}
            type="button"
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={on}
            onClick={() => onToggle(pos)}
            className={cn(optionTile(on), 'min-h-12 w-full items-center')}
          >
            <OptionKey n={pos + 1} on={on} />
            <span className="flex-1 whitespace-pre-wrap">
              <Inline text={q.choices[i]} />
            </span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * A question as the author reads it: each choice with its reason and its
 * misconception, then the detail and the lesson. `web-app/pages/author/questions/`
 */
export function Answered({ q, course }: { q: Question; course: Course | undefined }) {
  const view = feedbackView(answeredRight(q), course)
  return (
    <div className="space-y-stack">
      <p className="text-title whitespace-pre-wrap">
        <Inline text={block(q.prompt)} />
      </p>
      {q.code && <PythonCode code={q.code} />}
      <section className="space-y-1">
        <SectionHeading sub title={BANK_ANSWER} />
        {bankAnswer(q).map((row) => (
          <div key={row.key} className="py-1">
            <p className="whitespace-pre-wrap">
              <span className={row.ok ? 'text-verdict-passed' : 'text-verdict-wrong'}>{row.mark} </span>
              <Inline text={row.label} />
            </p>
            {row.note && (
              <p className="pl-4 text-meta whitespace-pre-wrap text-muted-foreground">
                <Inline text={row.note} />
              </p>
            )}
          </div>
        ))}
      </section>
      <FeedbackSections view={view} />
      {view.lessons.map((x) => (
        <LessonPanel key={x.slug} lesson={x} />
      ))}
    </div>
  )
}

function Tick(props: { label: string; hint?: string; on: boolean; onFlip: () => void }) {
  return (
    <label
      // one option tile, as a choice is drawn: picked reads bordered and tinted
      className={cn(optionTile(props.on), 'items-start')}
    >
      <Checkbox checked={props.on} onCheckedChange={props.onFlip} className="mt-1" />
      <span className="flex-1">
        <span className="whitespace-pre-wrap">
          <Inline text={props.label} />
        </span>
        {props.hint && <span className="block text-meta text-muted-foreground">{props.hint}</span>}
      </span>
    </label>
  )
}
