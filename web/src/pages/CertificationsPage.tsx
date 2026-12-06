import { Navigate, useParams, useSearchParams } from 'react-router'

import {
  BACK_KNOWLEDGE, foundationsCertifications, CERTS_NONE, CERTS_TITLE, certStates,
  knowledgeModuleSlug, MODULE_MISSING, OF,
} from '@climb/core'

import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'
import { CertDialog } from '@/knowledge/CertDialog'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { KNOWLEDGE, modulePath } from '@/knowledge/paths'

export function CertificationsPage() {
  const k = useKnowledge()
  const { board, certExams } = useLearner()
  const { module = '' } = useParams()
  const b = board(knowledgeModuleSlug(module))
  const c = b?.courses[0]
  const [params, setParams] = useSearchParams()
  if (b?.catalog.foundations) return <Navigate to={modulePath(module)} replace />
  const id = params.get('open')
  const breadcrumbs = [{ href: KNOWLEDGE, label: BACK_KNOWLEDGE }]
  if (c) breadcrumbs.push({ href: modulePath(c.slug), label: c.title })
  return (
    <section className="space-y-section">
      <PageHeader breadcrumbs={breadcrumbs} title={CERTS_TITLE} />
      <Loaded of={OF.certifications} state={loadedFrom(k, b ? { b, c } : undefined)}
        blankWhen={(page) => !page.c} blank={MODULE_MISSING}>
        {({ b, c }) => {
          if (!c) return null
          const states = certStates(b, c, certExams)
          const rows = foundationsCertifications(c, states)
          return rows.length ? (
            <>
              <PickPanel>
                {rows.map((row) => (
                  <PickRow key={row.id} title={row.title}
                    onOpen={() => setParams({ open: row.id }, { replace: true })}
                    stats={[{ label: '', value: `${row.progress} · ${row.coverage}` }]} />
                ))}
              </PickPanel>
              <CertDialog open={id && rows.some((r) => r.id === id) ? { c, b, states, id } : null}
                onClose={() => setParams({}, { replace: true })} />
            </>
          ) : <p className="text-meta text-muted-foreground">{CERTS_NONE}</p>
        }}
      </Loaded>
    </section>
  )
}
