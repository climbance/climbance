import {
  RUN_START_NOTE,
  RUN_START,
  runStartRefused,
  CARD_TRIGGER,
  CARD_WHEN_NOT,
  cardBrief,
  CARD_FORMS,
  formCards,
  cardPanel,
  type CardBrief,
  BRIEF_CORE_IDEA,
  BRIEF_MENTAL_MODEL,
  BRIEF_DECISION_AXES,
  CARD_BEFORE_SOLVING,
  cardKnowledge,
  BRIEF_OPEN,
  BACK_CARDS,
  OF,
  cardNote,
  startCardRun,
} from '@climb/core'
import { useLayoutEffect, useState } from 'react'
import { Link, useNavigationType, useParams } from 'react-router'

import { api, type Studied } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { useLearner } from '@/knowledge/learner'
import { subtopicPath } from '@/knowledge/paths'
import { CardStagePanel } from '@/components/CardStagePanel'
import { ErrorLine } from '@/components/ErrorLine'
import { FormCard } from '@/components/FormCard'
import { Loaded } from '@/components/Loaded'
import { Markdown } from '@/components/Markdown'
import { PageHeader } from '@/components/PageHeader'
import { Rail } from '@/components/PageFrame'
import { Panel, PanelFrame } from '@/components/Panel'
import { PageSection as Section } from '@/components/PageSection'
import { Button } from '@/components/ui/button'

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
  const { catalog } = useLearner()
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [slug, navigation])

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
          const brief = cardBrief(studied.card.brief)
          const forms = formCards(studied, now)
          const panel = cardPanel(studied, now)

          return (
            <div className="space-y-section">
              <Explanation trigger={studied.card.trigger} brief={brief} />

              {/* the frame's right column on a wide screen, and above the forms
                  on a narrower one: `web-app/pages/cards/card/` */}
              <Rail>
                {panel ? (
                  <CardStagePanel
                    panel={panel}
                    probes={studied.probes}
                    slug={slug}
                    rungPath={(problemSlug) => rungPath(problemSlug, slug)}
                  />
                ) : (
                  <Start onStart={study} starting={starting} refused={refused} />
                )}
              </Rail>

              <Section id="forms" title={CARD_FORMS} count={forms.length} body="bare">
                <div className="@container">
                  {/* each card at its own height: a row does not stretch to its taller neighbour */}
                  <div className="grid items-start gap-stack @xl:grid-cols-2">
                    {forms.map((form) => (
                      <FormCard key={form.id} form={form} card={slug} rungPath={(problemSlug) => rungPath(problemSlug, slug)} />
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
            </div>
          )
        }}
      </Loaded>
    </article>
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
        <Button onClick={onStart} busy={starting}>
          {RUN_START}
        </Button>
      </div>
      {refused && <ErrorLine>{runStartRefused(refused)}</ErrorLine>}
    </Panel>
  )
}

function rungPath(problemSlug: string, slug: string) {
  return `/algorithms/problems/${encodeURIComponent(problemSlug)}?card=${encodeURIComponent(slug)}`
}

// the card's explanation as one panel: when to reach for the technique beside
// when not to, then its core idea. `web-app/pages/cards/card/`
function Explanation({ trigger, brief }: { trigger: string; brief: CardBrief }) {
  return (
    <section>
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
