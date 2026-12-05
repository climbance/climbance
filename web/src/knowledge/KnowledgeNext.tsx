import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { continueCounts, continueLabel, continueLine, continuePlan, emptyContinue, EXAM_LINK, newRecord, type SessionRecord } from '@climb/core'

import { Button } from '@/components/ui/button'
import { linesOf, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { EXAM } from '@/knowledge/paths'

export function KnowledgeNext() {
  const k = useKnowledge()
  const { board, newLimit, now, acted } = useLearner()
  const navigate = useNavigate()
  const [empty, setEmpty] = useState(false)
  const sessions = useMemo(() => linesOf<SessionRecord>(k.records, 'session'), [k.records])

  const counts = useMemo(() => {
    const plan = continuePlan(board, null, newLimit)
    return plan && continueCounts(plan, now, sessions)
  }, [board, newLimit, now, sessions])
  if (!counts) return null
  const notice = empty && counts.empty ? emptyContinue({ ...counts, newLimit }) : null

  // Continue starts the next queue, or says why nothing is ready and offers the one act that changes that
  function start(c: { empty: boolean }) {
    if (!c.empty) return navigate('/knowledge/queue?mode=next')
    setEmpty(true)
  }

  async function raiseLimit() {
    setEmpty(false)
    await k.add('raise', newRecord.raise())
    navigate('/knowledge/queue?mode=next')
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-stack">
        <Button onClick={() => start(counts)}>
          {continueLabel(acted)}
        </Button>
        <Button variant="outline" asChild>
          <Link to={EXAM}>{EXAM_LINK}</Link>
        </Button>
      </div>
      <p className="text-meta text-muted-foreground">{continueLine(counts)}</p>
      {notice && (
        <div className="flex flex-wrap items-center gap-stack text-meta" role="status">
          <span>{notice.notice}</span>
          {notice.action && (
            <Button
              variant="outline"
              size="sm"
              className="relative z-10"
              onClick={() => void raiseLimit()}
            >
              {notice.action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
