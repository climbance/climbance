import { useMemo } from 'react'

import {
  FOUNDATIONS,
  MODULES_HEADING,
  MODULES_OF,
  NO_MODULES,
  PAUSED,
  QUESTIONS_PASSED,
  overviewProgress,
  overviewRows,
  syncErrorSummary,
} from '@climb/core'

import { ErrorLine } from '@/components/ErrorLine'
import { Loaded } from '@/components/Loaded'
import { Rail } from '@/components/PageFrame'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'
import { SectionHeading } from '@/components/SectionHeading'
import { Tag } from '@/components/Tag'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { KnowledgeHero } from '@/knowledge/KnowledgeHero'
import { useStudyNext } from '@/knowledge/studyNext'
import { KnowledgeHow, KnowledgeProgress } from '@/knowledge/KnowledgeRail'
import { useLearner } from '@/knowledge/learner'
import { modulePath } from '@/knowledge/paths'

// the Algorithms Overview's skeleton: the header, the hero, the modules and
// the right column: `web-app/pages/knowledge/home/`
export function KnowledgePage() {
  const k = useKnowledge()
  const { catalog, board, now, acted, newLimit } = useLearner()
  const picked = useStudyNext()

  const rows = useMemo(() => {
    const all = board(null)
    if (!catalog || !all) return undefined
    return overviewRows(all, now)
  }, [catalog, board, now])
  const progress = useMemo(
    () => (picked ? overviewProgress(board, newLimit, picked.pick, now) : null),
    [picked, board, newLimit, now],
  )

  return (
    <section className="space-y-section">
      <PageHeader title={FOUNDATIONS} />
      {/* a failed sync changes what the next queue serves, so the overview says so */}
      {k.sync.error && !k.sync.running && (
        <ErrorLine title={k.sync.error}>{syncErrorSummary(k.sync.error)}</ErrorLine>
      )}
      <KnowledgeHero picked={picked} />
      <Loaded of={MODULES_OF} state={loadedFrom(k, rows)} blank={NO_MODULES}>
        {(rows) => (
          <section className="space-y-stack">
            <SectionHeading title={MODULES_HEADING} />
            <PickPanel>
              {rows.map((row) => (
                <PickRow
                  key={row.c.slug}
                  to={modulePath(row.c.slug)}
                  title={row.c.title}
                  badge={row.c.paused && <Tag>{PAUSED}</Tag>}
                  // a fresh module's topics on one line, cut where the row ends
                  note={row.started ? row.note : <span className="block truncate">{row.note}</span>}
                  stats={row.stats}
                  progress={row.progress && { ...row.progress, label: QUESTIONS_PASSED }}
                />
              ))}
            </PickPanel>
          </section>
        )}
      </Loaded>
      {/* last, so a narrow window reads it under the page */}
      {picked && <Rail>{acted && progress ? <KnowledgeProgress progress={progress} /> : <KnowledgeHow />}</Rail>}
    </section>
  )
}
