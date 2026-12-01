import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import {
  CLEAR_FOCUS,
  CLEAR_FOCUS_BODY,
  CLEAR_FOCUS_KEEP,
  clearFocusTitle,
  continueLabel,
  continueCounts,
  continueOffered,
  continueLine,
  continuePlan,
  DUE_NOW,
  emptyContinue,
  EXAM_LINK,
  type Focus,
  focusOpens,
  FOCUS_CERT,
  FOCUS_NEXT,
  focusLabel,
  type FocusPart,
  focusTitle,
  focusView,
  LEARNING,
  NEW_LEFT,
  newRecord,
  RAISE_TODAY,
  STRICT,
  strictLabel,
  reviewAllLabel,
  DELAYED_OUTSIDE,
  type SessionRecord,
  continueAct,
  type EmptyAction,
} from '@climb/core'

import { Panel } from '@/components/Panel'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { linesOf, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { CERTIFICATIONS, EXAM, KNOWLEDGE, modulePath } from '@/knowledge/paths'

// the focus bar reads in the flame for what is held, retained then learning.
// What is owed reads neutral, since the flame is progress and a review is not
const PART_TONE: Record<FocusPart, string> = {
  retained: 'bg-brand',
  learning: 'bg-brand/65',
  review: 'bg-foreground/25',
  unseen: 'bg-muted',
}

// the knowledge study's next step: the focus and how far it has got, then
// Continue, the press starting the next queue. The knowledge home holds it
// with the focus's presses, and the board holds it as a reading whose panel
// opens the home: `web-app/pages/practice/board/`
// a certification focus opens its conditions, any other its module's map
function focusPath(f: Focus): string {
  const to = focusOpens(f)
  if ('cert' in to) return `${CERTIFICATIONS}?${new URLSearchParams({ open: to.cert })}`
  return `${modulePath(to.module)}?tab=map`
}

export function KnowledgeNext({ controls }: { controls: boolean }) {
  const k = useKnowledge()
  const { catalog, focus, board, newLimit, certExams, now, acted } = useLearner()
  const navigate = useNavigate()
  const [empty, setEmpty] = useState(false)
  const sessions = useMemo(() => linesOf<SessionRecord>(k.records, 'session'), [k.records])

  const next = useMemo(() => {
    const all = board(null)
    if (!catalog || !all) return undefined
    const plan = continuePlan(board, focus, null, newLimit)
    return {
      counts: plan && continueCounts(plan, all, now, sessions),
      panel: focus && plan ? focusView(plan.b, focus, plan.queue, certExams, now) : null,
    }
  }, [catalog, board, focus, newLimit, certExams, now, sessions])
  if (!next) return null
  const { counts, panel } = next
  const notice = empty && counts?.empty ? emptyContinue({ ...counts, newLimit, focus }) : null
  const reviewAll = notice?.action?.kind === 'review' ? 0 : (counts?.reviewAll ?? 0)

  function setFocus(f: Focus | null) {
    void k.add('focus', newRecord.focus(f))
  }

  // Continue starts the next queue, or says why nothing is ready and offers the one act that changes that
  function start(c: { empty: boolean }) {
    if (!c.empty) return navigate('/knowledge/queue?mode=next')
    setEmpty(true)
  }

  async function act(kind: EmptyAction) {
    setEmpty(false)
    const step = continueAct(kind)
    if (step.raise) await k.add('raise', newRecord.raise())
    if (step.clearFocus) setFocus(null)
    if (step.open === 'queue') navigate('/knowledge/queue?mode=next')
    else if (step.open === 'review') navigate('/knowledge/queue?mode=review')
    else if (step.open === 'certs') navigate(CERTIFICATIONS)
  }

  const reading = focus && panel && (
    <>
      <div className="flex flex-wrap items-center gap-stack">
        <p className="flex-1 font-medium">
          {/* the whole panel is the link: on the home the focus opens what it
              covers, and on the board it opens the home, where its presses are */}
          <Link
            to={controls ? focusPath(focus) : KNOWLEDGE}
            className="after:absolute after:inset-0 after:rounded-xl"
          >
            {focusTitle(focusLabel(focus, catalog))}
          </Link>
        </p>
        {controls && (
          <>
            <Toggle
              size="sm"
              variant="outline"
              className="relative z-10"
              pressed={!!focus.strict}
              onPressedChange={(strict) => setFocus({ ...focus, strict })}
              aria-label={strictLabel(!!focus.strict)}
            >
              {STRICT}
            </Toggle>
            {/* clearing asks first, as archiving a module does */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" className="relative z-10">
                  <X />
                  {CLEAR_FOCUS}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{clearFocusTitle(focusLabel(focus, catalog))}</AlertDialogTitle>
                  <AlertDialogDescription>{CLEAR_FOCUS_BODY}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{CLEAR_FOCUS_KEEP}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => setFocus(null)}>
                    {CLEAR_FOCUS}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </div>
      {panel.total > 0 && (
        <div className="flex h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          {panel.parts.map((part) =>
            part.v ? (
              <div key={part.k} className={PART_TONE[part.k]} style={{ flex: part.v }} />
            ) : null,
          )}
        </div>
      )}
      <p className="text-meta text-muted-foreground">{panel.summary}</p>
      <div className="flex flex-wrap items-center gap-stack text-meta">
        <span>
          <span className="tabular-nums">{panel.due}</span> {DUE_NOW}
        </span>
        {panel.learning > 0 && (
          <span>
            <span className="tabular-nums">{panel.learning}</span> {LEARNING}
          </span>
        )}
        <span>
          <span className="tabular-nums">{panel.newLeft}</span> {NEW_LEFT}
        </span>
        {controls && (
          <Button
            variant="outline"
            size="sm"
            className="relative z-10"
            onClick={() => void k.add('raise', newRecord.raise())}
          >
            <Plus />
            {RAISE_TODAY}
          </Button>
        )}
      </div>
      {panel.next && (
        <p className="text-meta">
          {FOCUS_NEXT} {panel.next}
        </p>
      )}
      {panel.cert && (
        <p className="text-meta">
          {FOCUS_CERT} {panel.cert}
        </p>
      )}
    </>
  )

  // the board holds Continue in the focus it serves, and the counts the
  // focus already reads are left out there: `web-app/pages/practice/board/`
  const inFocus = !controls && !!reading
  const go = (
    <div className="space-y-1">
      <div className="flex gap-stack">
        <Button
          // a panel press reads at a lower weight than a page's act
          variant={controls ? 'default' : 'secondary'}
          className={inFocus ? 'relative z-10' : undefined}
          disabled={!continueOffered(counts)}
          onClick={() => continueOffered(counts) && start(counts)}
        >
          {continueLabel(acted)}
        </Button>
        {/* the second way in, at a lower weight, on the knowledge home: `web-app/pages/knowledge/home/` */}
        {controls && (
          <Button variant="outline" asChild>
            <Link to={EXAM}>{EXAM_LINK}</Link>
          </Button>
        )}
      </div>
      {counts && (!inFocus || reviewAll > 0) && (
        <p className="text-meta text-muted-foreground">
          {!inFocus && continueLine(counts, !!focus?.strict)}
          {reviewAll > 0 && (
            <>
              {!inFocus && ' · '}
              <Link
                to="/knowledge/queue?mode=review"
                className="relative z-10 font-medium underline-offset-4 hover:underline"
              >
                {reviewAllLabel(reviewAll)}
              </Link>
            </>
          )}
        </p>
      )}
      {counts?.delayedOutside && (
        <Link to="/knowledge/queue?delayed=outside" className="relative z-10 text-meta underline">
          {DELAYED_OUTSIDE}
        </Link>
      )}
      {notice && (
        <div className="flex flex-wrap items-center gap-stack text-meta" role="status">
          <span>{notice.notice}</span>
          {notice.action && (
            <Button
              variant="outline"
              size="sm"
              className="relative z-10"
              onClick={() => void act(notice.action!.kind)}
            >
              {notice.action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  )

  if (!controls)
    return (
      <Panel className={reading ? 'relative transition-colors hover:bg-accent' : undefined}>
        {reading}
        {go}
      </Panel>
    )
  return (
    <>
      {reading && <Panel className="relative transition-colors hover:bg-accent">{reading}</Panel>}
      {go}
    </>
  )
}
