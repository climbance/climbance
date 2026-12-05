import { useEffect, useId, useMemo, useReducer, useState } from 'react'

import {
  block,
  choiceOrder,
  detailSections,
  LETTERS,
  taughtBy,
  verdictView,
  yourAnswer,
  type AnswerRow,
  answeredRight,
  bankAnswer,
  BANK_ANSWER,
  type Course,
  type Question,
  type YourAnswer,
  type Result,
  ASK_ANSWER,
  ASK_SAID_ELSE,
  ASK_SAID_TRAP,
  ASK_TICK_RECALLED,
  ASK_TRAPS,
  askChoose,
  detailAccepted,
  DETAIL_NONE,
  DETAIL_YOU,
  DETAIL_YOUR_ANSWER,
  DETAIL_YOURS,
  ANSWER_DETAILS,
  askAct,
  askReducer,
  askResult,
  initialAsk,
  keyPointLabel,
  estimateShown,
  metricShown,
  optionMarks,
  type OptionMark,
  offersChoices,
  ESTIMATE_ANSWER,
} from '@climb/core'

import { ArrowRight, Check, ChevronDown, X } from 'lucide-react'
import { Link } from 'react-router'

import { Diagram } from '@/components/Diagram'
import { Inline } from '@/components/Inline'
import { Markdown } from '@/components/Markdown'
import { SectionHeading } from '@/components/SectionHeading'
import { PlainCode, PythonCode } from '@/components/PythonCode'
import { optionMarkText, optionTile } from '@/components/optionTile'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { FlawCall, FlawStated } from '@/knowledge/FlawStated'
import { TraceStated } from '@/knowledge/TraceStated'
import { useLearner } from '@/knowledge/learner'
import { lessonPath } from '@/knowledge/paths'
import { cn } from '@/lib/utils'

type Props = {
  q: Question
  course: Course | undefined
  head: string // the line naming where the question sits and why it is served
  onAnswered: (r: Result) => void
  onNext: () => void
  // an exam shows no verdict until its end: the answer moves on at once
  exam?: { last: boolean }
  // opens an answer's lesson over the queue, which following its link would end
  onLesson?: (course: string, slug: string, anchor: string) => void
}

// one question, one act at a time: the answer, then the verdict and Next.
// `web-app/pages/knowledge/queue/`
export function Ask({ q, course, head, onAnswered, onNext, exam, onLesson }: Props) {
  // shuffled on each display, so a position carries no answer
  const order = useMemo(() => choiceOrder(q.choices.length), [q])
  // the answer's state and its one press, as core keeps them for every platform
  const [state, dispatch] = useReducer(askReducer, undefined, initialAsk)
  const { picked, text, revealed, recalled, fell, wrong, result } = state
  const [details, setDetails] = useState(false)
  const detailsId = useId()
  const multi = q.answer.length > 1
  const press = askAct(q, state, exam ?? null)

  // an exam moves on at once; elsewhere the verdict reads before Next
  function act() {
    if (press.act === 'next') return onNext()
    if (press.act === 'reveal') return dispatch({ type: 'reveal' })
    if (!press.enabled) return
    const r = askResult(q, order, state)
    onAnswered(r)
    if (exam) onNext()
    else dispatch({ type: 'answered', result: r })
  }
  const toggle = (pos: number) => dispatch({ type: 'pick', pos, multi })

  // a digit picks an option, and Enter submits or moves on: a reader at a
  // keyboard answers faster than by pointer
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented || document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable=true]')) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return
      const pos = Number(event.key) - 1
      if (!result && offersChoices(q) && pos >= 0 && pos < order.length) {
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
    <article className="min-w-0 overflow-hidden rounded-2xl bg-card">
      <div className="space-y-stack p-4 sm:p-6">
        <p className="text-meta text-muted-foreground">{head}</p>
        <h2 className="text-title font-medium text-pretty whitespace-pre-wrap [&_code]:text-[0.85em]">
          <Inline text={block(q.prompt)} />
        </h2>
        {q.code && <PythonCode code={q.code} />}
        <EstimateStated q={q} />
        <MetricStated q={q} />
        <FlawStated
          q={q}
          tapped={result ? (result.drill?.tapped ?? null) : state.tapped}
          answered={!!result}
          onTap={result ? undefined : (line) => dispatch({ type: 'tap', line })}
        />
        <TraceStated
          q={q}
          tapped={result ? (result.drill?.tapped ?? null) : state.tapped}
          answered={!!result}
          onTap={result ? undefined : (step) => dispatch({ type: 'tap', line: step })}
        />
        {q.judge && !result && (
          <FlawCall on={state.calledClean} onClean={() => dispatch({ type: 'clean' })} />
        )}

        {offersChoices(q) && (
          <Choices
            q={q}
            order={order}
            picked={picked}
            disabled={!!result}
            marks={result ? optionMarks(result) : undefined}
            onToggle={toggle}
          />
        )}

        {(q.format === 'short' || q.format === 'estimate') && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (press.act === 'submit') act()
            }}
          >
            <Input
              aria-label={q.estimate ? `${ESTIMATE_ANSWER}, ${q.estimate.unit}` : ASK_ANSWER}
              placeholder={q.estimate?.unit}
              inputMode={q.estimate ? 'decimal' : undefined}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              value={text}
              disabled={!!result}
              onChange={(event) => dispatch({ type: 'text', text: event.target.value })}
            />
          </form>
        )}

        {q.format === 'card' && revealed && (
          <div className="space-y-2">
            <p className="font-medium">{ASK_TICK_RECALLED}</p>
            {q.key.map((point, i) => (
              <Tick
                key={i}
                label={keyPointLabel(i, block(point))}
                on={recalled.has(i)}
                disabled={!!result}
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
                disabled={!!result}
                onFlip={() => dispatch({ type: 'fall', i })}
              />
            ))}
            <Tick
              label={ASK_SAID_ELSE}
              on={wrong}
              disabled={!!result}
              onFlip={() => dispatch({ type: 'wrong' })}
            />
          </div>
        )}
      </div>
      {result && (
        <section className="border-t border-border bg-muted/35">
          <div className="px-4 py-5 sm:px-6" aria-live="polite">
            <Verdict r={result} />
          </div>
          <button type="button" aria-expanded={details} aria-controls={detailsId}
            onClick={() => setDetails(!details)}
            className="flex min-h-12 w-full items-center justify-between gap-3 border-y border-border px-4 text-left text-meta font-medium hover:bg-accent focus-visible:outline-primary focus-visible:-outline-offset-2 sm:px-6">
            {ANSWER_DETAILS}
            <ChevronDown aria-hidden className={cn('size-5 transition-transform motion-reduce:transition-none', details && 'rotate-180')} />
          </button>
          <div id={detailsId} hidden={!details}>
            {details && <Details r={result} course={course} onLesson={onLesson} />}
          </div>
        </section>
      )}
      <footer className={cn('flex flex-wrap items-center justify-end gap-3 px-4 py-3 sm:px-6', !result && 'border-t border-border')}>
        {!result && offersChoices(q) && order.length > 1 && (
          <span className="mr-auto hidden text-meta text-muted-foreground [@media(hover:hover)_and_(pointer:fine)]:inline">
            Keys 1–{Math.min(9, order.length)} to select
          </span>
        )}
        <Button className="min-h-11 min-w-24" disabled={!press.enabled} onClick={act}>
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
  disabled,
  marks,
  onToggle,
}: {
  q: Question
  order: number[]
  picked: number[]
  disabled: boolean
  marks?: OptionMark[] // once answered: the correct tiles, and a wrong pick
  onToggle?: (pos: number) => void
}) {
  const multi = q.answer.length > 1
  return (
    <div className="space-y-2" role={multi ? 'group' : 'radiogroup'}>
      {multi && <p className="text-meta text-muted-foreground">{askChoose(q.answer.length)}</p>}
      {order.map((i, pos) => {
        const on = picked.includes(pos)
        const mark = marks?.[pos]
        return (
          <button
            key={pos}
            type="button"
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={on}
            disabled={disabled}
            onClick={() => onToggle?.(pos)}
            className={cn(
              'flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left focus-visible:outline-primary',
              !disabled && 'hover:bg-accent',
              on && !disabled && 'border-primary bg-primary-container/60',
              mark?.tone === 'passed' && 'border-verdict-passed/50 bg-verdict-passed/10',
              mark?.tone === 'wrong' && 'border-verdict-wrong/45 bg-verdict-wrong/5',
            )}
          >
            <span className={cn(
              'grid size-7 shrink-0 place-items-center rounded-md bg-muted text-meta font-semibold',
              on && !disabled && 'bg-primary text-primary-foreground',
            )}>{LETTERS[pos]}</span>
            <span className="flex-1 whitespace-pre-wrap">
              <Inline text={q.choices[i]} />
            </span>
            {mark && (
              <span className={cn(optionMarkText(mark.tone), 'flex shrink-0 items-center gap-1')}>
                {mark.tone === 'passed' ? <Check aria-hidden size={16} /> : <X aria-hidden size={16} />}
                {mark.label}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/**
 * A question as the queue draws it once answered right, its detail open, for
 * the author's questions page: `web-app/pages/author/questions/`.
 */
export function Answered({ q, course }: { q: Question; course: Course | undefined }) {
  const r = answeredRight(q)
  return (
    <div className="space-y-stack">
      <p className="text-heading whitespace-pre-wrap">
        <Inline text={block(q.prompt)} />
      </p>
      {q.code && <PythonCode code={q.code} />}
      <EstimateStated q={q} />
      <MetricStated q={q} />
      <FlawStated q={q} tapped={r.drill?.tapped ?? null} answered />
      <TraceStated q={q} tapped={r.drill?.tapped ?? null} answered />
      {offersChoices(q) && (
        <Choices q={q} order={r.order} picked={r.picked} disabled marks={optionMarks(r)} />
      )}
      <Verdict r={r} />
      <Details r={r} course={course} answered={{ title: BANK_ANSWER, rows: bankAnswer(q) }} />
    </div>
  )
}

/** A pick-the-metric drill's cases: the expected answer and each system's output. */
function MetricStated({ q }: { q: Question }) {
  const shown = metricShown(q)
  if (!shown) return null
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-meta">
        <thead>
          <tr className="text-muted-foreground">
            {shown.header.map((h) => (
              <th key={h} className="pr-3 pb-1 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono">
          {shown.rows.map((row, i) => (
            <tr key={i} className="border-t border-border">
              {row.map((value, j) => (
                <td key={j} className="py-1 pr-3 align-top">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** An estimate's texts and the values it states, each by its label. */
function EstimateStated({ q }: { q: Question }) {
  const shown = estimateShown(q)
  if (!shown) return null
  return (
    <div className="space-y-stack">
      {shown.texts.map((t) => (
        <div key={t.label} className="space-y-1">
          <p className="text-meta text-muted-foreground">{t.label}</p>
          <p className="rounded-md bg-muted p-3 whitespace-pre-wrap">{t.text}</p>
        </div>
      ))}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {shown.given.map((g) => (
          <div key={g.label} className="contents">
            <dt className="text-muted-foreground">{g.label}</dt>
            <dd className="font-mono">{g.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Tick(props: {
  label: string
  hint?: string
  on: boolean
  disabled: boolean
  onFlip: () => void
}) {
  return (
    <label
      // one option tile, as a choice is drawn: picked reads bordered and tinted
      className={cn(optionTile(props.on), 'items-start')}
    >
      <Checkbox
        checked={props.on}
        disabled={props.disabled}
        onCheckedChange={props.onFlip}
        className="mt-1"
      />
      <span className="flex-1">
        <span className="whitespace-pre-wrap">
          <Inline text={props.label} />
        </span>
        {props.hint && <span className="block text-meta text-muted-foreground">{props.hint}</span>}
      </span>
    </label>
  )
}

export function Verdict({ r }: { r: Result }) {
  const { head, explain, note, misconceptions, measured } = verdictView(r)
  return (
    <div className="space-y-2 leading-relaxed">
      {head && (
        <p
          className={cn('font-medium', head.correct ? 'text-verdict-passed' : 'text-verdict-wrong')}
        >
          {head.text}
        </p>
      )}
      {explain && (
        <p className="whitespace-pre-wrap">
          <Inline text={explain} />
        </p>
      )}
      {misconceptions.map((line) => (
        <p key={line} className="whitespace-pre-wrap">
          <Inline text={line} />
        </p>
      ))}
      {measured && (
        <div>
          <p>{measured.label}</p>
          <ul className="list-disc space-y-1 pl-5">
            {measured.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {note && <p className="text-meta text-muted-foreground">{note}</p>}
    </div>
  )
}

export function Details({
  r,
  course,
  onLesson,
  answered,
}: {
  r: Result
  course: Course | undefined
  onLesson?: (course: string, slug: string, anchor: string) => void
  // the author's reading in place of the learner's own answer: `bankAnswer`
  answered?: { title: string; rows: AnswerRow[] }
}) {
  const answer: YourAnswer = answered ? { kind: 'rows', rows: answered.rows } : yourAnswer(r)
  const sections = detailSections(r.q)
  const { catalog } = useLearner()
  const lessons = taughtBy(r.q, course, catalog?.lessonsDone)
  return (
    <Panel>
      {answer && (
        <Section title={answered?.title ?? DETAIL_YOUR_ANSWER}>
          {answer.kind === 'rows' ? (
            answer.rows.map((row) => (
              <div key={row.key} className={cn('rounded-md px-2 py-1', row.yours && 'bg-muted')}>
                <p className="whitespace-pre-wrap">
                  <span className={row.ok ? 'text-verdict-passed' : 'text-verdict-wrong'}>
                    {row.mark}{' '}
                  </span>
                  <Inline text={row.label} />
                  {row.yours && <span className="text-muted-foreground">{DETAIL_YOURS}</span>}
                </p>
                {row.note && (
                  <p className="pl-4 text-meta whitespace-pre-wrap text-muted-foreground">
                    <Inline text={row.note} />
                  </p>
                )}
              </div>
            ))
          ) : (
            <p>
              {DETAIL_YOU} <span className="font-mono">{answer.you}</span>
              <span className="text-muted-foreground">{detailAccepted(answer.accepted)}</span>
            </p>
          )}
        </Section>
      )}
      {sections.map((x) => (
        <Section key={x.title} title={x.title}>
          {'mermaid' in x ? (
            <Diagram source={x.mermaid} />
          ) : 'table' in x ? (
            <Markdown>{x.table}</Markdown>
          ) : 'code' in x ? (
            <PlainCode wrap={x.wrap}>{x.code}</PlainCode>
          ) : 'items' in x ? (
            <ul className="list-disc space-y-1 pl-5">
              {x.items.map((item, i) => (
                <li key={i} className="whitespace-pre-wrap">
                  <Inline text={item} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="whitespace-pre-wrap">
              <Inline text={x.text} />
            </p>
          )}
        </Section>
      ))}
      {!answer && sections.length === 0 && (
        <p className="text-meta text-muted-foreground">{DETAIL_NONE}</p>
      )}
      {lessons.map((x) => (
        <p key={x.slug} className="text-meta">
          {onLesson ? (
            <button
              type="button"
              onClick={() => onLesson(x.course, x.slug, x.anchor)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {x.label}
            </button>
          ) : (
            <Link
              to={lessonPath(x.course, x.slug, x.anchor)}
              className="font-medium underline-offset-4 hover:underline"
            >
              {x.label}
            </Link>
          )}
        </p>
      ))}
    </Panel>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <SectionHeading sub title={title} />
      {children}
    </section>
  )
}
