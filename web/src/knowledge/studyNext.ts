import { useMemo, useState } from 'react'
import { studyNext, type AttemptRecord, type SessionRecord, type StudyNext } from '@climb/core'

import { linesOf, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'

/** Continue's first pick and the moment it was read at. */
export interface Picked {
  pick: StudyNext
  at: number
}

/** Continue's first pick, read once the copy is ready: the hero never changes after it appears. */
export function useStudyNext(): Picked | null {
  const k = useKnowledge()
  const { ready, catalog, board, newLimit, now } = useLearner()
  const [held, setHeld] = useState<Picked | null>(null)
  const read = useMemo(() => {
    if (!ready || !catalog) return null
    const src = {
      catalog,
      attempts: linesOf<AttemptRecord>(k.records, 'attempt'),
      sessions: linesOf<SessionRecord>(k.records, 'session'),
    }
    const pick = studyNext({ board, limit: newLimit, src, now })
    return pick && { pick, at: now }
  }, [ready, catalog, board, newLimit, now, k.records])
  // the first reading is kept, set during render as React's derived-state pattern does
  if (!held && read) setHeld(read)
  return held ?? read
}
