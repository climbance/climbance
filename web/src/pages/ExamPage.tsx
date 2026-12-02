import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import {
  block,
  type Catalog,
  ExamRun,
  type ExamRecords,
  certById,
  certExam,
  examChoice,
  examLines,
  examOpening,
  examModule,
  type ExamPlan,
  LETTERS,
  levelExam,
  levelName,
  levels,
  openLevel,
  questionHead,
  type Result,
  setting,
  SIZE_SAVE_MS,
  sizeToSave,
  type SettingRecord,
  validSetting,
  youLine,
  EXAM_DONE,
  EXAM_LEVEL,
  EXAM_MODULE,
  EXAM_NOTE,
  EXAM_SIZE,
  EXAM_TITLE,
  examReviewMissed,
  examReviewNext,
  QUEUE_STOP,
  examModuleChoice,
  NO_MODULES,
  newRecord,
  certExamRule,
  CERT_EXAM_MISSING,
  CERT_EXAM_START,
  BACK_CERTIFICATIONS,
  BACK_KNOWLEDGE,
  OF,
  placementPlan,
  PLACEMENT_NAME,
  PLACEMENT_NONE_LEFT,
  offersChoices,
  optionMarks,
} from '@climb/core'

import { optionMarkText, optionTile } from '@/components/optionTile'
import { FlawStated } from '@/knowledge/FlawStated'
import { TraceStated } from '@/knowledge/TraceStated'
import { Choice } from '@/components/Choice'
import { PickPanel, PickRow } from '@/components/PickRow'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Ask, Details, Verdict } from '@/knowledge/Ask'
import { linesOf, loadedFrom, useKnowledge, type Knowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { CERTIFICATIONS, KNOWLEDGE, modulePath } from '@/knowledge/paths'

// an exam's choices, the exam itself and its results, on one page: the sample
// is drawn at the start, so a reload returns to the choices. `web-app/pages/knowledge/exam/`
export function ExamPage() {
  const k = useKnowledge()
  const learner = useLearner()
  const [params] = useSearchParams()
  const [plan, setPlan] = useState<ExamPlan | null>(null)
  const cert = params.get('cert')
  const place = params.get('place')
  const topic = params.get('topic')

  const catalog = learner.catalog
  if (place && topic && catalog)
    return <PlacementRunning module={place} topic={topic} catalog={catalog} />
  if (plan && catalog)
    return <ExamRunning plan={plan} catalog={catalog} back={cert ? CERTIFICATIONS : KNOWLEDGE} />
  const certified = certById(catalog, cert)?.x
  return (
    <section className="space-y-section">
      <PageHeader
        back={
          cert
            ? { to: CERTIFICATIONS, label: BACK_CERTIFICATIONS }
            : { to: KNOWLEDGE, label: BACK_KNOWLEDGE }
        }
        title={certified?.title ?? EXAM_TITLE}
        note={EXAM_NOTE}
      />
      <Loaded of={OF.exam} state={loadedFrom(k, catalog ?? undefined)}>
        {(catalog) =>
          cert ? (
            <CertChoice id={cert} catalog={catalog} onStart={setPlan} />
          ) : (
            <LevelChoice catalog={catalog} onStart={setPlan} />
          )
        }
      </Loaded>
    </section>
  )
}

function LevelChoice({ catalog, onStart }: { catalog: Catalog; onStart: (p: ExamPlan) => void }) {
  const k = useKnowledge()
  const { focus, board } = useLearner()
  // opens on the focus, which the phone and the web share
  const [opening] = useState(() => examOpening(catalog, focus))
  const [selected, setCourse] = useState(opening.course)
  const course = examModule(catalog, selected)
  // a level the user picked, else the one the board opens on as it loads
  const [picked, setLevel] = useState<number | null>(opening.level)
  const stored = setting(linesOf<SettingRecord>(k.records, 'setting'), 'exam_size')
  const [size, setSize] = useState(String(stored))
  const b = useMemo(() => (course === null ? null : board(course)), [board, course])
  const level = picked ?? openLevel(b, levels(catalog.rules))
  const choice = useMemo(() => examChoice(b, catalog.rules, level, size), [b, catalog, level, size])
  const save = sizeToSave(size, stored)
  // the size last written, so a pause, a press and a leave store one record between them
  const written = useRef<number | null>(null)
  const write = (n: number | null) => {
    if (n === null || n === written.current) return
    written.current = n
    void k.add('setting', newRecord.setting('exam_size', n))
  }
  const latest = useRef({ save, write })
  useEffect(() => {
    latest.current = { save, write }
  })

  // the size is a setting, saved shortly after typing stops and on leaving, as the phone saves it
  useEffect(() => {
    if (save === null) return
    const t = setTimeout(() => latest.current.write(save), SIZE_SAVE_MS)
    return () => clearTimeout(t)
  }, [save])
  useEffect(() => () => latest.current.write(latest.current.save), [])

  if (!catalog.courses.length) return <p className="text-meta text-muted-foreground">{NO_MODULES}</p>

  return (
    <section className="space-y-section">
      <div className="space-y-stack">
        <Choice label={EXAM_MODULE}>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            className="w-auto flex-wrap"
            value={course ?? ''}
            onValueChange={(v) => v && setCourse(v)}
          >
            {catalog.courses.map((c) => (
              <ToggleGroupItem key={c.slug} value={c.slug}>
                {examModuleChoice(c)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Choice>
        <Choice label={EXAM_LEVEL}>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            className="w-auto flex-wrap"
            value={String(level)}
            onValueChange={(v) => v && setLevel(Number(v))}
          >
            {levels(catalog.rules).map((l) => (
              <ToggleGroupItem key={l} value={String(l)}>
                {levelName(catalog.rules, l)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Choice>
        <div className="flex items-center gap-stack">
          <Label htmlFor="exam-size">{EXAM_SIZE}</Label>
          <Input
            id="exam-size"
            inputMode="numeric"
            className="w-24 tabular-nums"
            value={size}
            aria-invalid={!validSetting('exam_size', choice.n)}
            onChange={(e) => setSize(e.target.value)}
          />
        </div>
        <Button
          disabled={!b || !choice.count}
          onClick={() => {
            if (!b) return
            // a size typed just before the press is saved with the start, not lost to the timer
            write(save)
            onStart(levelExam(b, level, choice.n))
          }}
        >
          {choice.label}
        </Button>
      </div>
    </section>
  )
}

function CertChoice({
  id,
  catalog,
  onStart,
}: {
  id: string
  catalog: Catalog
  onStart: (p: ExamPlan) => void
}) {
  const { board } = useLearner()
  const found = certById(catalog, id)
  const b = found ? board(found.c.slug) : null
  return (
    <section className="space-y-section">
      {found && b ? (
        <Panel>
          <p>{certExamRule(found.x.rule.size, found.x.rule.passShare)}</p>
          <div>
            <Button
              onClick={() => {
                const p = certExam(b, found.c, id)
                if (p) onStart(p)
              }}
            >
              {CERT_EXAM_START}
            </Button>
          </div>
        </Panel>
      ) : (
        <p className="text-meta text-muted-foreground">{CERT_EXAM_MISSING}</p>
      )}
    </section>
  )
}

// a topic's placement, drawn once from the board as the page opens; its Done returns to the module
function PlacementRunning({
  module,
  topic,
  catalog,
}: {
  module: string
  topic: string
  catalog: Catalog
}) {
  const { board } = useLearner()
  const [plan] = useState(() => {
    const b = board(module)
    const c = b?.courses[0]
    return b && c ? placementPlan(b, c, topic) : null
  })
  if (!plan)
    return (
      <section className="space-y-section">
        <PageHeader back={{ to: KNOWLEDGE, label: BACK_KNOWLEDGE }} title={PLACEMENT_NAME} />
        <p className="text-meta text-muted-foreground">{PLACEMENT_NONE_LEFT}</p>
      </section>
    )
  return <ExamRunning plan={plan} catalog={catalog} back={modulePath(module)} />
}

// a queue's baseline test runs here too, and its Done returns to the queue
export function ExamRunning({
  plan,
  catalog,
  back,
}: {
  plan: ExamPlan
  catalog: Catalog
  back: string | (() => void)
}) {
  const k = useKnowledge()
  const [run] = useState(() => new ExamRun(plan, catalog.courses))
  const [, rerender] = useState(0)
  const out = run.outcome

  // leaving through the navigation ends the exam the same way; a closed tab
  // leaves no record. The cleanup reads the latest `add`
  const latest = useRef(k)
  useEffect(() => {
    latest.current = k
  })
  useEffect(() => () => store(latest.current.add, run.end()), [run])

  function act(step: () => ExamRecords | null | void) {
    store(k.add, step() ?? null)
    rerender((n) => n + 1)
  }

  const q = run.question
  const course = q ? catalog.courses.find((c) => c.slug === q.course) : undefined
  const reviewed = run.reviewed

  return (
    <section className="space-y-section">
      <PageHeader
        title={run.title}
        aside={
          run.phase === 'ask' ? (
            <Button variant="outline" size="sm" onClick={() => act(() => run.stop())}>
              <X />
              {QUEUE_STOP}
            </Button>
          ) : (
            <span className="text-meta tabular-nums">
              {out.score}/{out.n}
            </span>
          )
        }
      />

      {q ? (
        <Ask
          key={run.index}
          q={q}
          course={course}
          head={questionHead(course, catalog.rules, q, '', false)}
          exam={{ last: run.last }}
          onAnswered={(r) => act(() => run.answer(r))}
          onNext={() => act(() => run.next())}
        />
      ) : reviewed ? (
        <Reviewed
          r={reviewed}
          catalog={catalog}
          last={run.reviewLast}
          onNext={() => act(() => run.nextMissed())}
        />
      ) : (
        <Panel>
          <p>
            <span className="text-title tabular-nums">
              {out.score}/{out.n}
            </span>
            <span className="ml-2 text-meta text-muted-foreground">{out.percent}%</span>
          </p>
          <PickPanel>
            {out.byTopic.map((t) => (
              <PickRow key={t.topic} title={t.title} stats={[{ label: '', value: t.value }]} />
            ))}
          </PickPanel>
          <div className="flex gap-stack">
            {out.missed.length > 0 && (
              <Button variant="outline" onClick={() => act(() => run.review())}>
                {examReviewMissed(out.missed.length)}
              </Button>
            )}
            {typeof back === 'string' ? (
              <Button asChild>
                <Link to={back}>{EXAM_DONE}</Link>
              </Button>
            ) : (
              <Button onClick={back}>{EXAM_DONE}</Button>
            )}
          </div>
        </Panel>
      )}
    </section>
  )
}

// the answers, the stint and a certification's record are stored together at the end
function store(add: Knowledge['add'], records: ExamRecords | null) {
  for (const line of examLines(records)) void add(line.kind, line.record)
}

// a missed question, read back: the learner's reply, the key and the detail
function Reviewed({
  r,
  catalog,
  last,
  onNext,
}: {
  r: Result
  catalog: Catalog
  last: boolean
  onNext: () => void
}) {
  const course = catalog.courses.find((c) => c.slug === r.q.course)
  const marks = optionMarks(r)
  return (
    <div className="space-y-stack">
      <p className="text-meta text-muted-foreground">
        {questionHead(course, catalog.rules, r.q, '', false)}
      </p>
      <p className="text-heading whitespace-pre-wrap">{block(r.q.prompt)}</p>
      <FlawStated q={r.q} tapped={r.drill?.tapped ?? null} answered />
      <TraceStated q={r.q} tapped={r.drill?.tapped ?? null} answered />
      {offersChoices(r.q) && (
        <ul className="space-y-2">
          {r.order.map((i, pos) => {
            const mark = marks[pos]
            return (
              <li
                key={pos}
                // read back, not offered: no hover
                className={optionTile(r.picked.includes(pos), false, mark?.tone)}
              >
                <span className="font-medium">{LETTERS[pos]}</span>
                <span className="flex-1 whitespace-pre-wrap">{r.q.choices[i]}</span>
                {mark && <span className={optionMarkText(mark.tone)}>{mark.label}</span>}
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-meta">{youLine(r)}</p>
      <Verdict r={r} />
      <Details r={r} course={course} />
      <Button onClick={onNext}>{examReviewNext(last)}</Button>
    </div>
  )
}
