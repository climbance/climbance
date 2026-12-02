import { useMemo } from 'react'
import { Link } from 'react-router'

import {
  CERTIFICATIONS_LINK,
  LESSONS_LINK,
  MODULES_HEADING,
  MODULES_OF,
  NO_MODULES,
  syncErrorSummary,
  FOUNDATIONS,
  KNOWLEDGE_NOTE,
  knowledgeHome,
} from '@climb/core'

import { ErrorLine } from '@/components/ErrorLine'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'
import { KnowledgeNext } from '@/knowledge/KnowledgeNext'
import { ModuleRow } from '@/knowledge/ModuleRow'
import { SectionHeading } from '@/components/SectionHeading'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { CERTIFICATIONS, LESSONS, lessonPath } from '@/knowledge/paths'

export function KnowledgePage() {
  const k = useKnowledge()
  const { catalog, board, certExams, now } = useLearner()

  const home = useMemo(() => {
    const all = board(null)
    if (!catalog || !all) return undefined
    return knowledgeHome(all, certExams, now)
  }, [catalog, board, certExams, now])

  return (
    <section className="space-y-section">
      <PageHeader title={FOUNDATIONS} note={KNOWLEDGE_NOTE} />
      {/* a failed sync changes what the next queue serves, so the home says so */}
      {k.sync.error && !k.sync.running && (
        <ErrorLine title={k.sync.error}>{syncErrorSummary(k.sync.error)}</ErrorLine>
      )}
      {/* the lessons are a step down from the home: `web-app/README.md`, The structure */}
      <p className="flex gap-4 text-meta">
        <Link to={LESSONS} className="font-medium underline-offset-4 hover:underline">
          {LESSONS_LINK}
        </Link>
        <Link to={CERTIFICATIONS} className="font-medium underline-offset-4 hover:underline">
          {CERTIFICATIONS_LINK}
        </Link>
      </p>
      <Loaded
        of={MODULES_OF}
        state={loadedFrom(k, home)}
        blank={NO_MODULES}
        blankWhen={(h) => h.rows.length === 0}
      >
        {({ rows, toRead, toTake }) => (
          <>
            {/* the next steps the rules would take, for a reader who never opens
                the lessons or the certifications: rows, since each opens a page */}
            {(toTake || toRead) && (
              <PickPanel>
                {toTake && (
                  <PickRow
                    to={`${CERTIFICATIONS}?${new URLSearchParams({ open: toTake.id })}`}
                    title={toTake.line}
                    stats={[]}
                  />
                )}
                {toRead && (
                  <PickRow
                    to={lessonPath(toRead.c.slug, toRead.lesson.slug)}
                    title={toRead.line}
                    stats={[]}
                  />
                )}
              </PickPanel>
            )}
            <KnowledgeNext controls />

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
