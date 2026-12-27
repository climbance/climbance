import {
  LAB_LINE,
  LAB_START,
  OF,
  SECTION_AI_ENGINEERING,
  START_HERE,
  labStart,
  labTitle,
  usedAgo,
  type ListedLab,
  type OfferedScenario,
  type ScenarioRow,
} from '@climb/core'
import { useState } from 'react'
import { Link } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Hero } from '@/components/Panel'
import { PickPanel, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { Tag } from '@/components/Tag'
import { Button } from '@/components/ui/button'
import { useStarting, type Starting } from '@/lab/starting'
import { LAB_PATH } from '@/lib/navSections'
import { NotFoundPage } from '@/pages/NotFoundPage'

type Offered = { scenarios: OfferedScenario[]; labs: ListedLab[] }

async function offered(signal: AbortSignal) {
  const [scenarios, labs] = await Promise.all([
    api.GET('/api/lab/scenarios', { signal }),
    api.GET('/api/labs', { signal }),
  ])
  return scenarios.data && labs.data
    ? { data: { scenarios: scenarios.data, labs: labs.data } }
    : { error: scenarios.error ?? labs.error }
}

// the AI Engineering section's home, where a lab is started or returned to:
// `web-app/pages/lab/start.md`
export function HomePage() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const state = useLoaded<Offered>(offered, 'labs')
  if (me.data && !me.data.features.includes('lab')) return <NotFoundPage />

  return (
    <section className="space-y-section">
      <PageHeader title={SECTION_AI_ENGINEERING} note={LAB_LINE} />
      <Loaded of={OF.labs} state={me.data ? state : { retry: me.retry, error: me.error }}>
        {(data) => <Start {...data} />}
      </Loaded>
    </section>
  )
}

const labPath = (lab: ListedLab) => `${LAB_PATH}/${lab.id}`

function Start({ scenarios, labs }: Offered) {
  const [now] = useState(() => Date.now())
  const starting = useStarting()
  const { first, challenges, open, earlier } = labStart(scenarios, labs)
  return (
    <>
      {'lab' in first ? (
        <Hero label={LAB_START.last} title={labTitle(first.lab.scenario)} note={LAB_START.used(usedAgo(first.lab.used_at, now))}>
          <Button size="hero" asChild>
            <Link to={labPath(first.lab)}>{LAB_START.proceed}</Link>
          </Button>
        </Hero>
      ) : (
        <Hero
          label={START_HERE}
          title={
            <span className="flex flex-wrap items-center gap-3">
              {first.scenario.title}
              {first.scenario.draft && <Tag>{LAB_START.draft}</Tag>}
            </span>
          }
          note={[first.scenario.description, first.scenario.goal].filter(Boolean).join(' ')}
        >
          <StartPress hero scenario={first.scenario} starting={starting}>
            {LAB_START.start}
          </StartPress>
        </Hero>
      )}
      {starting.failed && <ErrorLine>{starting.failed}</ErrorLine>}
      <Scenarios title={LAB_START.challenges} rows={challenges} starting={starting} />
      {/* no heading: the one row is named as the section would be */}
      <Scenarios rows={open} starting={starting} />
      {earlier.length > 0 && (
        <section className="space-y-stack">
          <SectionHeading title={LAB_START.earlier} count={earlier.length} />
          <PickPanel>
            {earlier.map((lab) => (
              <PickRow
                key={lab.id}
                to={labPath(lab)}
                title={labTitle(lab.scenario)}
                stats={[{ label: LAB_START.used(usedAgo(lab.used_at, now)), value: null }]}
              />
            ))}
          </PickPanel>
        </section>
      )}
    </>
  )
}

function Scenarios({ title, rows, starting }: { title?: string; rows: ScenarioRow[]; starting: Starting }) {
  if (!rows.length) return null
  return (
    <section className="space-y-stack">
      {title && <SectionHeading title={title} />}
      <PickPanel>
        {rows.map(({ scenario, lab }) => (
          <PickRow
            key={scenario.id}
            title={scenario.title}
            badge={scenario.draft && <Tag>{LAB_START.draft}</Tag>}
            note={scenario.description}
            stats={[]}
            aside={
              // a phone's row has no width for two presses side by side
              <span className="flex flex-col gap-2 sm:flex-row">
                {lab && (
                  <Button variant="outline" asChild>
                    <Link to={labPath(lab)} aria-label={`${LAB_START.proceed}: ${scenario.title}`}>
                      {LAB_START.proceed}
                    </Link>
                  </Button>
                )}
                <StartPress scenario={scenario} starting={starting} quiet={lab !== null}>
                  {lab ? LAB_START.again : LAB_START.start}
                </StartPress>
              </span>
            }
          >
            {scenario.goal && (
              <p className="mt-1 text-meta">
                <span className="text-muted-foreground">{LAB_START.goal}</span> {scenario.goal}
              </p>
            )}
          </PickRow>
        ))}
      </PickPanel>
    </section>
  )
}

function StartPress({
  scenario,
  starting,
  hero = false,
  quiet = false,
  children,
}: {
  scenario: OfferedScenario
  starting: Starting
  hero?: boolean
  quiet?: boolean
  children: string
}) {
  return (
    <Button
      size={hero ? 'hero' : 'default'}
      variant={hero ? 'default' : quiet ? 'ghost' : 'outline'}
      busy={starting.busy === scenario.id}
      disabled={starting.busy !== null}
      onClick={() => starting.start(scenario.id)}
      aria-label={`${children}: ${scenario.title}`}
    >
      {children}
    </Button>
  )
}
