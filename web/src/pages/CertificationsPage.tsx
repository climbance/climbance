import { Navigate, useParams, useSearchParams } from 'react-router'

import {
  BACK_KNOWLEDGE, foundationsCertifications, CERTS_NONE, CERTS_TITLE, certStates,
  knowledgeModuleSlug, MODULE_MISSING, OF,
} from '@climb/core'

import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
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
              <ul className="divide-y divide-border overflow-hidden rounded-lg bg-card">
                {rows.map((row) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => setParams({ open: row.id }, { replace: true })}
                      className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-accent">
                      <span className="font-semibold">{row.title}</span>
                      <span className="text-meta text-muted-foreground">{row.progress} · {row.coverage}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <CertDialog open={id && rows.some((r) => r.id === id) ? { c, b, states, id } : null}
                onClose={() => setParams({}, { replace: true })} />
            </>
          ) : <p className="text-meta text-muted-foreground">{CERTS_NONE}</p>
        }}
      </Loaded>
    </section>
  )
}
