import {
  LADDER_GAP,
  LADDER_TITLE,
  ladderView,
  PROBES_ASIDE,
  PROBES_TITLE,
  RECALL_TITLE,
  probeState,
  RUN_START_NOTE,
  runStartLabel,
  runStartRefused,
  CARD_TRIGGER,
  CARD_WHEN_NOT,
  cardBrief,
  CARD_FORMS,
  formCards,
  type CardBrief,
  BRIEF_CORE_IDEA,
  BRIEF_MENTAL_MODEL,
  BRIEF_DECISION_AXES,
  CARD_BEFORE_SOLVING,
  cardKnowledge,
  BRIEF_OPEN,
  CARD_TEMPLATES,
  BACK_CARDS,
  OF,
  RUNGS_SOLVED,
  FORMS_RECALLED,
  PROBES_DRAWN,
  NEXT_RUNG,
  PICK_ACTION,
  rungRecordLabel,
  cardNote,
  cardProgress,
  cardSteps,
  startCardRun,
  cardSubtopics,
  CARD_SUBTOPICS,
  subtopicLabel,
} from '@climb/core'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router'

import { api, type Studied } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { useLearner } from '@/knowledge/learner'
import { subtopicPath } from '@/knowledge/paths'
import { SectionHeading } from '@/components/SectionHeading'
import { ErrorLine } from '@/components/ErrorLine'
import { FormCard } from '@/components/FormCard'
import { Loaded } from '@/components/Loaded'
import { Markdown } from '@/components/Markdown'
import { PageHeader } from '@/components/PageHeader'
import { ProblemList } from '@/components/ProblemRow'
import { Rail } from '@/components/PageFrame'
import { Panel, PanelFrame, Stat, Stats } from '@/components/Panel'
import { PageSection as Section } from '@/components/PageSection'
import { SectionBar } from '@/components/SectionBar'
import { TemplatePanel } from '@/components/TemplatePanel'
import { ProgressBar } from '@/components/ProgressBar'
import { StepStrip } from '@/components/StepStrip'
import { Tag } from '@/components/Tag'
import { Button } from '@/components/ui/button'
import { useSections } from '@/lib/sections'

const CARD_LINKS = [
  { id: 'trigger', label: 'Explanation' },
  { id: 'ladder', label: 'Ladder & probes' },
  { id: 'templates', label: CARD_TEMPLATES },
]

export function CardPage() {
  // the moment the page opened, which a run's age is read at
  const [now] = useState(() => Date.now())
  const { slug = '' } = useParams()
  const studied = useLoaded(
    (signal) => api.GET('/api/cards/{slug}', { params: { path: { slug } }, signal }),
    `card:${slug}`,
  )
  const [starting, setStarting] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const data = studied.data
  const { catalog } = useLearner()
  const { hash, search } = useLocation()
  const navigate = useNavigate()
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    if (!hash && navigation !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [slug, hash, navigation])
  const { current, jump } = useSections(data ? CARD_LINKS : [])
  const destination = data && CARD_LINKS.find(({ id }) => hash === `#${id}`)
  useEffect(() => {
    if (destination) jump(destination.id)
  }, [destination, jump])

  // the ladder is measured from the start, so the press is what opens a run
  async function study() {
    setStarting(true)
    setRefused(null)
    const started = await startCardRun(api, slug)
    setStarting(false)
    if (started.ok) studied.retry()
    else setRefused(started.refused)
  }

  return (
    <article className="space-y-section">
      <PageHeader
        back={{ to: '/algorithms/cards', label: BACK_CARDS }}
        title={studied.data?.card.title ?? slug}
        note={studied.data && cardNote(studied.data, now)}
      />
      <Loaded of={OF.card} state={studied}>
        {(studied) => {
          // the recall of each form, read on the form itself
          const recall = new Map(studied.recall.map((one) => [one.template_id, one]))
          const brief = cardBrief(studied.card.brief)
          const forms = formCards(studied, now)

          return (
            <div className="space-y-section">
              <SectionBar
                items={CARD_LINKS}
                current={current}
                onJump={(id) => (hash === `#${id}` ? jump(id) : navigate({ search, hash: id }))}
              />

              {/* the act in the frame's right column, beside the reading:
                  `web-app/pages/cards/card/` */}
              <Rail>
                {/* what studying this card has reached, or the press that
                      starts measuring it: the ladder counts the attempts made
                      after it */}
                {studied.run ? (
                  <Progress studied={studied} now={now} />
                ) : (
                  <Start
                    onStart={study}
                    starting={starting}
                    refused={refused}
                  />
                )}

                <Subtopics card={studied.card} courses={catalog?.courses ?? []} />
              </Rail>

              <Explanation id="trigger" trigger={studied.card.trigger} brief={brief} />

              <Section id="forms" title={CARD_FORMS} count={forms.length} body="bare">
                <div className="@container">
                  <div className="grid gap-stack @xl:grid-cols-2">
                    {forms.map((form) => (
                      <FormCard key={form.id} form={form} card={slug} rungPath={(id) => rungPath(id, slug)} />
                    ))}
                  </div>
                </div>
              </Section>

              <BeforeSolving brief={brief} card={studied.card} courses={catalog?.courses ?? []} />

              {[
                // the Open section reads on the optional form, and here when no form is optional
                ...(brief.open && !forms.some((one) => one.hard)
                  ? [{ id: 'brief-open', title: BRIEF_OPEN, text: brief.open }]
                  : []),
                ...brief.others,
              ].map((part) => (
                <Section key={part.id} id={part.id} title={part.title}>
                  <Markdown>{part.text}</Markdown>
                </Section>
              ))}

              <LadderView studied={studied} slug={slug} />
              {studied.probes.length > 0 && <ProbesView studied={studied} slug={slug} />}

              <Section
                id="templates"
                title={CARD_TEMPLATES}
                count={studied.card.templates.length}
                body="bare"
              >
                <div className="space-y-stack">
                  {studied.card.templates.map((template) => (
                    <TemplatePanel
                      key={template.slug}
                      template={template}
                      card={studied.card.slug}
                      recalled={recall.get(template.id)}
                    />
                  ))}
                </div>
              </Section>
            </div>
          )
        }}
      </Loaded>
    </article>
  )
}

// the three folds a run makes readable, as counts: the ladder's progress, the
// forms recalled, and the probes the start drew
function Progress({ studied, now }: { studied: Studied; now: number }) {
  const { solved, rungs, recalled, forms, probes, next, recallable } = cardProgress(studied)
  const steps = cardSteps(studied.status, now)

  return (
    <Panel>
      {steps && <StepStrip view={steps} />}
      <Stats>
        <Stat value={`${solved}/${rungs}`} label={RUNGS_SOLVED} />
        <Stat value={`${recalled}/${forms}`} label={FORMS_RECALLED} />
        <Stat value={probes} label={PROBES_DRAWN} />
        {/* a recall is offered where some form carries the cases that check it */}
        {recallable && (
          <Button variant="outline" size="sm" className="ml-auto" asChild>
            <Link to={`/algorithms/cards/${encodeURIComponent(studied.card.slug)}/recall`}>
              {RECALL_TITLE}
            </Link>
          </Button>
        )}
      </Stats>
      {/* the ladder's progress, drawn as the cards list draws it */}
      <ProgressBar value={solved} total={rungs} label={RUNGS_SOLVED} />
      {/* the rung's title on a line of its own, so a long one cannot push
          the press past the column */}
      {next && (
        <div className="space-y-2 pt-2">
          <p className="eyebrow text-muted-foreground">{NEXT_RUNG}</p>
          <p className="font-semibold">{next.title}</p>
          <Button asChild className="w-full">
            <Link to={rungPath(next.problemId, studied.card.slug)}>{PICK_ACTION.problem}</Link>
          </Button>
        </div>
      )}
    </Panel>
  )
}

function Start({
  onStart,
  starting,
  refused,
}: {
  onStart: () => void
  starting: boolean
  refused: string | null
}) {
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-stack">
        <p className="text-meta text-muted-foreground">{RUN_START_NOTE}</p>
        <Button onClick={onStart} disabled={starting}>
          {runStartLabel(starting)}
        </Button>
      </div>
      {refused && <ErrorLine>{runStartRefused(refused)}</ErrorLine>}
    </Panel>
  )
}

function rungPath(problemId: string, slug: string) {
  return `/algorithms/problems/${encodeURIComponent(problemId)}?card=${encodeURIComponent(slug)}`
}

// the rungs, their progress and the forms nothing covers. `content-repo/cards.md`: a gap
// is reported rather than filled with another problem
function LadderView({ studied, slug }: { studied: Studied; slug: string }) {
  const view = ladderView(studied)
  return (
    <Section
      id="ladder"
      body="bare"
      title={LADDER_TITLE}
      // the run's panel counts the rungs solved
      count={view.count}
    >
      <div className="space-y-stack">
        <ProblemList
          rows={view.rows.map((rung) => ({
            key: rung.problemId,
            to: rungPath(rung.problemId, slug),
            title: rung.title,
            difficulty: rung.difficulty,
            status:
              rung.solved === null
                ? null
                : { mark: rung.solved ? 'solved' : null, label: rungRecordLabel(rung.solved) },
            note: rung.covered,
            stats: [rung.need],
          }))}
        />
        {view.gaps.map((gap) => (
          <p key={gap} className="flex items-baseline gap-3 text-meta text-muted-foreground">
            {gap}
            <Tag>{LADDER_GAP}</Tag>
          </p>
        ))}
      </div>
    </Section>
  )
}

// drawn at the start and never from the ladder, so they read apart from it
function ProbesView({ studied, slug }: { studied: Studied; slug: string }) {
  return (
    <Section
      id="probes"
      body="bare"
      title={PROBES_TITLE}
      count={studied.probes.length}
      aside={PROBES_ASIDE}
    >
      <ProblemList
        rows={studied.probes.map((one) => ({
          key: one.problem.id,
          to: rungPath(one.problem.id, slug),
          title: one.problem.title,
          difficulty: one.problem.difficulty ?? null,
          status: null,
          note: probeState(one.attempted),
        }))}
      />
    </Section>
  )
}

// the subtopics holding the facts the card's forms rest on: `content-repo/cards-and-subtopics.md`,
// Cards and subtopics
function Subtopics({
  card,
  courses,
}: {
  card: Studied['card']
  courses: Parameters<typeof cardSubtopics>[0]
}) {
  const found = cardSubtopics(courses, card)
  if (found.length === 0) return null
  return (
    <section className="space-y-1">
      <SectionHeading sub title={CARD_SUBTOPICS} />
      <p className="flex flex-wrap gap-x-4">
        {found.map((one) => (
          <Link
            key={`${one.module}/${one.sub}`}
            to={subtopicPath(one.module, one.sub)}
            className="font-medium underline-offset-4 hover:underline"
          >
            {subtopicLabel(one)}
          </Link>
        ))}
      </p>
    </section>
  )
}

// the card's explanation as one panel: when to reach for the technique beside
// when not to, then its core idea. `web-app/pages/cards/card/`
function Explanation({ id, trigger, brief }: { id: string; trigger: string; brief: CardBrief }) {
  return (
    <section id={id} className="scroll-mt-16">
      <PanelFrame>
        <div className="@container divide-y">
          <div className={brief.outOfScope ? 'grid gap-gutter px-5 py-4 @xl:grid-cols-2' : 'px-5 py-4'}>
            <Labelled label={CARD_TRIGGER} text={trigger} />
            {brief.outOfScope && <Labelled label={CARD_WHEN_NOT} text={brief.outOfScope} />}
          </div>
          {brief.coreIdea && (
            <div className="px-5 py-4">
              <Labelled label={BRIEF_CORE_IDEA} text={brief.coreIdea} />
            </div>
          )}
        </div>
      </PanelFrame>
    </section>
  )
}

// one part of the card's prose under its eyebrow
function Labelled({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0 space-y-2">
      <p className="eyebrow text-muted-foreground">{label}</p>
      <Markdown>{text}</Markdown>
    </div>
  )
}

// the brief's reference for the solve: the mental model beside the decision
// axes, and the knowledge page holding the complexity and the pitfalls
function BeforeSolving({
  brief,
  card,
  courses,
}: {
  brief: CardBrief
  card: Studied['card']
  courses: Parameters<typeof cardKnowledge>[0]
}) {
  if (!brief.mentalModel && !brief.decisionAxes) return null
  const knowledge = cardKnowledge(courses, card)
  const both = brief.mentalModel && brief.decisionAxes
  return (
    <Section
      id="before-solving"
      title={CARD_BEFORE_SOLVING}
      body="bare"
      aside={
        knowledge && (
          <Link
            to={subtopicPath(knowledge.subtopic.module, knowledge.subtopic.sub)}
            className="font-medium underline-offset-4 hover:underline"
          >
            {knowledge.label}
          </Link>
        )
      }
    >
      <Panel className="@container">
        <div className={both ? 'grid gap-gutter @xl:grid-cols-2' : undefined}>
          {brief.mentalModel && <Labelled label={BRIEF_MENTAL_MODEL} text={brief.mentalModel} />}
          {brief.decisionAxes && <Labelled label={BRIEF_DECISION_AXES} text={brief.decisionAxes} />}
        </div>
      </Panel>
    </Section>
  )
}
