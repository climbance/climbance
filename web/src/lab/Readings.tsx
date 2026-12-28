import { LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'
import { memo } from 'react'

import type { Trace } from '@/api/client'
import { Disclosure } from '@/components/Disclosure'
import { PythonCode } from '@/components/PythonCode'
import { idleWhy, traceOf, unansweredWhy, type Answered } from '@/lab/answered'
import { Calls } from '@/lab/Calls'
import type { Naming } from '@/lab/names'
import { Value } from '@/lab/Value'
import { cn } from '@/lib/utils'

// each is memoised: the page renders on every keystroke, and an output can be
// long. All three read the latest request

export const Answer = memo(function Answer({ latest, names }: { latest: Answered; names: Naming }) {
  const why = unansweredWhy(latest, names)
  if (why !== null) return <Note>{why}</Note>
  if (latest.state !== 'finished')
    return (
      <p className={cn('text-meta', latest.state === 'failed' ? 'text-destructive' : 'text-muted-foreground')}>
        {LAB_WORDS.unanswered[latest.state]}
      </p>
    )
  return (
    <>
      <Value of={latest.output} />
      <Cut from={traceOf(latest.system.output!, latest)?.cut_from} />
    </>
  )
})

// what a worker returned, wherever its value was opened from
export const Output = memo(function Output({ worker, latest, names }: { worker: string; latest: Answered; names: Naming }) {
  const trace = traceOf(worker, latest)
  return trace ? <Returned trace={trace} /> : <NotReached worker={worker} latest={latest} names={names} />
})

// what one worker did, under its editor
export const Readings = memo(function Readings({
  lab,
  worker,
  latest,
  names,
  edited,
}: {
  lab: string
  worker: string
  latest: Answered
  names: Naming
  // the editor holds other code than the code that ran
  edited: boolean
}) {
  const trace = traceOf(worker, latest)
  // a function that has not returned can have called a model
  const calls = latest.traces.find((each) => each.worker === worker)?.calls ?? []
  const returned = trace && (
    <>
      <Heading>{LAB_WORDS.output}</Heading>
      <Returned trace={trace} />
    </>
  )
  return (
    <div className="flex flex-col gap-2">
      {trace?.simulated_seconds != null && (
        <p className="text-right text-meta text-muted-foreground">
          {LAB_WORDS.took(trace.simulated_seconds)}
        </p>
      )}
      {/* a failure first: the inputs under it can fill the panel */}
      {trace?.error != null && returned}
      {!trace && <NotReached worker={worker} latest={latest} names={names} />}
      {/* one place in the tree, so an opened call stays open as the function returns */}
      {calls.length > 0 && (
        <>
          <Heading>{LAB_WORDS.calls}</Heading>
          <Calls calls={calls} lab={lab} request={latest.id} />
        </>
      )}
      {trace && (
        <>
          <Heading>{LAB_WORDS.inputs}</Heading>
          <dl className="flex flex-col gap-2">
            {Object.entries(trace.inputs).map(([name, value]) => (
              <div key={name}>
                <dt className="text-meta text-muted-foreground">{name}</dt>
                <dd>
                  <Value of={value} />
                  {trace.cut_inputs.includes(name) && <Note>{LAB_WORDS.cutInput}</Note>}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {trace && trace.error == null && returned}
      {trace && edited && (
        <Disclosure
          summary={(open) => (
            <span className="flex items-center gap-1 text-meta font-medium">
              <ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} />
              {LAB_WORDS.code}
            </span>
          )}
        >
          <PythonCode code={latest.system.workers[worker]} />
        </Disclosure>
      )}
    </div>
  )
})

const Returned = ({ trace }: { trace: Trace }) =>
  trace.error == null ? (
    <>
      <Value of={trace.output} />
      <Cut from={trace.cut_from} />
    </>
  ) : (
    <pre className="max-h-64 overflow-auto rounded-md bg-error-container p-3 font-mono text-code break-words whitespace-pre-wrap text-on-error-container">
      {trace.error}
    </pre>
  )

const Heading = ({ children }: { children: string }) => (
  <h3 className="text-meta font-medium">{children}</h3>
)

const Note = ({ children }: { children: string }) => (
  <p className="text-meta text-muted-foreground">{children}</p>
)

// the record keeps the start of a long output
const Cut = ({ from }: { from?: number | null }) =>
  from == null ? null : <Note>{LAB_WORDS.cut(from)}</Note>

function NotReached({ worker, latest, names }: { worker: string; latest: Answered; names: Naming }) {
  const why = idleWhy(worker, latest, names)
  if (why !== null) return <Note>{`${LAB_WORDS.notReached} ${why}`}</Note>
  if (latest.state === 'running') return <Note>{LAB_WORDS.unanswered.running}</Note>
  const started = latest.traces.some((each) => each.worker === worker && each.started !== null)
  return <Note>{started ? LAB_WORDS.stopped : LAB_WORDS.notReached}</Note>
}
