import { LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'

import type { LabCheck } from '@/api/client'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { caseRow, expectedIn, resultOf } from '@/lab/checked'
import { cn } from '@/lib/utils'

const words = LAB_WORDS.check

// a check's cases in the part panel, one open at a time under its row:
// `web-app/pages/lab/check.md`, The report
export function Report({
  check,
  heading,
  open,
  answer,
  unread,
  onOpen,
  free,
  onSend,
}: {
  check: LabCheck
  // takes the focus as the verdict is pressed
  heading: RefObject<HTMLHeadingElement | null>
  // the open case, by its place, and its answer
  open: number | null
  answer: ReactNode
  // why a case could not be read
  unread: string | null
  // told of a press on a case, open or not
  onOpen: (at: number) => void
  // the lab runs nothing, so the open case can be sent again
  free: boolean
  onSend: () => void
}) {
  const limited = check.requirements.some(({ most }) => most !== null)
  return (
    <div className="flex min-h-0 flex-1 flex-col text-meta">
      <h2 ref={heading} tabIndex={-1} className="flex h-8 shrink-0 items-center gap-3 border-b px-3 font-medium -outline-offset-3!">
        {words.report}
        <span className="min-w-0 truncate font-normal text-muted-foreground tabular-nums">{resultOf(check)}</span>
      </h2>
      {unread !== null && <div role="alert" className="p-3"><ErrorLine>{unread}</ErrorLine></div>}
      {check.state !== 'running' && (
        <ol aria-label={words.cases} className="min-h-0 flex-1 overflow-auto py-1">
          {check.cases.map((each, at) => (
            <li key={each.request_id}>
              <button
                type="button"
                id={caseRow(at)}
                aria-expanded={open === at}
                onClick={() => onOpen(at)}
                className="flex w-full items-baseline gap-2 px-3 py-1.5 text-left hover:bg-accent aria-expanded:bg-accent max-sm:py-2.5"
              >
                <ChevronRight aria-hidden className={cn('size-4 shrink-0 self-center transition-transform', open === at && 'rotate-90')} />
                <span className="w-5 shrink-0 text-right text-muted-foreground tabular-nums">{at + 1}</span>
                <span className={cn('min-w-0 flex-1', open !== at && 'truncate')}>{each.asked.join(', ')}</span>
                {limited && each.called_large && <span className="shrink-0 text-muted-foreground">{words.calledLarge}</span>}
                <span className={cn('shrink-0', each.right ? 'text-verdict-passed' : 'text-verdict-wrong')}>
                  {each.right ? words.right : words.wrong}
                </span>
              </button>
              {open === at && <OpenCase check={check} of={each} answer={answer} free={free} onSend={onSend} />}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function OpenCase({
  check,
  of,
  answer,
  free,
  onSend,
}: {
  check: LabCheck
  of: LabCheck['cases'][number]
  answer: ReactNode
  free: boolean
  onSend: () => void
}) {
  return (
    <div className="flex flex-col gap-2 border-b px-4 pt-2 pb-4">
      {check.outdated && <p>{words.older}</p>}
      <h3 className="font-medium">{words.answered}</h3>
      {answer}
      {of.failure === 'too_long' && <p>{words.tooLong}</p>}
      {!of.right && (
        <>
          <h3 className="mt-1 font-medium">{words.expected}</h3>
          {expectedIn(of).map(({ line, why }) => (
            <div key={line} className="break-words">
              <p>{line}</p>
              {why !== null && <p className="text-verdict-wrong">{why}</p>}
            </div>
          ))}
          <h3 className="mt-1 font-medium">{words.misses}</h3>
          <ul className="list-disc space-y-0.5 pl-5">
            {of.missed.map((each) => (
              <li key={each}>{check.requirements[each].text}</li>
            ))}
          </ul>
        </>
      )}
      <Button variant="outline" className="mt-1 self-start" disabled={!free} onClick={onSend}>
        {words.again}
      </Button>
    </div>
  )
}
