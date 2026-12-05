import { useMemo } from 'react'

import {
  MODULES_HEADING,
  MODULES_OF,
  NO_MODULES,
  syncErrorSummary,
  FOUNDATIONS,
  knowledgeHome,
} from '@climb/core'

import { ErrorLine } from '@/components/ErrorLine'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel } from '@/components/PickRow'
import { KnowledgeNext } from '@/knowledge/KnowledgeNext'
import { ModuleRow } from '@/knowledge/ModuleRow'
import { SectionHeading } from '@/components/SectionHeading'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'

export function KnowledgePage() {
  const k = useKnowledge()
  const { catalog, board, now } = useLearner()

  const home = useMemo(() => {
    const all = board(null)
    if (!catalog || !all) return undefined
    return knowledgeHome(all, now)
  }, [catalog, board, now])

  return (
    <section className="space-y-section">
      <PageHeader title={FOUNDATIONS} />
      {/* a failed sync changes what the next queue serves, so the home says so */}
      {k.sync.error && !k.sync.running && (
        <ErrorLine title={k.sync.error}>{syncErrorSummary(k.sync.error)}</ErrorLine>
      )}
      <Loaded
        of={MODULES_OF}
        state={loadedFrom(k, home)}
        blank={NO_MODULES}
      >
        {(rows) => (
          <>
            <KnowledgeNext />

            <section className="space-y-stack">
              <SectionHeading title={MODULES_HEADING} count={rows.length} />
              <PickPanel>
                {rows.map((row) => (
                  <ModuleRow key={row.c.slug} row={row} />
                ))}
              </PickPanel>
            </section>
          </>
        )}
      </Loaded>
    </section>
  )
}
