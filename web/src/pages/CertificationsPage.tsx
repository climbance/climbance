import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  certById,
  foundationsCertifications,
  CERTS_NONE,
  CERTS_TITLE,
  certStates,
  modulesInOrder,
  type CertStatus,
  type Course,
  BACK_KNOWLEDGE,
  OF,
} from '@climb/core'

import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PageSection } from '@/components/PageSection'
import { SectionBar } from '@/components/SectionBar'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { CertDialog } from '@/knowledge/CertDialog'
import { useLearner } from '@/knowledge/learner'
import { KNOWLEDGE } from '@/knowledge/paths'
import { StartSheet, type Scope } from '@/knowledge/StartSheet'
import { type Sections, useSections } from '@/lib/sections'

type Picked = { course: string; id: string }

// released certifications by module: `web-app/pages/knowledge/certifications/`
export function CertificationsPage() {
  const k = useKnowledge()
  const { catalog, board, order, certExams } = useLearner()
  const [params] = useSearchParams()
  // the home's ready certification opens on its conditions
  const [picked, setPicked] = useState<Picked | null>(() => {
    const id = params.get('open')
    const found = certById(catalog, id)
    return found && id ? { course: found.c.slug, id } : null
  })
  const [starting, setStarting] = useState<Scope | null>(null)

  const modules = useMemo(() => {
    if (!catalog || !board(null)) return undefined
    return modulesInOrder(catalog.courses, order, board, (c) => !!c.certs).map(({ c, b }) => ({
      c,
      b,
      states: certStates(b, c, certExams),
    }))
  }, [catalog, board, order, certExams])

  const shown = picked && modules?.find((m) => m.c.slug === picked.course)
  const sections = useSections((modules ?? []).map(({ c }) => ({ id: c.slug, label: c.title })))

  return (
    <section className="space-y-section">
      <PageHeader
        back={{ to: KNOWLEDGE, label: BACK_KNOWLEDGE }}
        title={CERTS_TITLE}
      />
      <Loaded of={OF.certifications} state={loadedFrom(k, modules)} blank={CERTS_NONE}>
        {(modules) => (
          <>
            <SectionBar items={sections.items} current={sections.current} onJump={sections.jump} />
            {modules.map(({ c, states }) => (
              <CertificationList
                key={c.slug}
                sections={sections}
                c={c}
                states={states}
                onPick={(id) => setPicked({ course: c.slug, id })}
              />
            ))}
          </>
        )}
      </Loaded>

      <CertDialog
        open={
          shown && picked ? { c: shown.c, b: shown.b, states: shown.states, id: picked.id } : null
        }
        onClose={() => setPicked(null)}
        onStart={setStarting}
      />
      <StartSheet scope={starting} onClose={() => setStarting(null)} />
    </section>
  )
}

function CertificationList(props: {
  sections: Sections
  c: Course
  states: Map<string, CertStatus>
  onPick: (id: string) => void
}) {
  const { c, states } = props
  const rows = foundationsCertifications(c, states)
  return (
    <PageSection
      id={c.slug}
      title={c.title}
      count={rows.length}
      body="bare"
      closed={props.sections.closed(c.slug)}
      onToggle={props.sections.toggle}
    >
      <ul className="divide-y">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="flex w-full items-start justify-between gap-stack rounded-md py-2 text-left hover:bg-accent"
              onClick={() => props.onPick(row.id)}
            >
              <span>{row.title}</span>
              <span className="text-meta text-muted-foreground">{row.progress} · {row.coverage}</span>
            </button>
          </li>
        ))}
      </ul>
    </PageSection>
  )
}
