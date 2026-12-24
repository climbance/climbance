import { LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'
import { memo, type ReactNode } from 'react'

import { Disclosure } from '@/components/Disclosure'
import { PythonCode } from '@/components/PythonCode'
import { Tag } from '@/components/Tag'
import { steps, type Answered, type Reading, type Side, type Step } from '@/lab/compare'
import { Value } from '@/lab/Value'
import { cn } from '@/lib/utils'

type Asked = { latest: Answered; previous?: Answered }

// the latest answer beside the one before it, always both: an edit that
// changed nothing should read as such
export const Answers = memo(function Answers({ latest, previous }: Asked) {
  const answer = ({ run }: Answered) =>
    run.error == null ? (
      <Value of={run.output} />
    ) : (
      <p className="text-meta text-destructive">{LAB_WORDS.noAnswer}</p>
    )
  return <Beside latest={answer(latest)} previous={previous && answer(previous)} />
})

// what a worker returned, wherever its value was opened from
export const Output = memo(function Output({ worker, ...asked }: Asked & { worker: string }) {
  const step = stepOf(worker, asked)
  return step ? <Returned step={step} /> : <NotReached />
})

// what one worker did in the latest request, beside the one before it.
// Memoised: the page renders on every keystroke, and an output can be long
export const Readings = memo(function Readings({ worker, ...asked }: Asked & { worker: string }) {
  const step = stepOf(worker, asked)
  if (!step) return <NotReached />
  const { latest, previous, changed } = step
  const took = [previous, latest]
    .map((side) => side?.trace.simulated_seconds)
    .filter((each) => each != null)
  const failed = latest?.trace.error != null
  const returned = (
    <>
      <Heading>{LAB_WORDS.output}</Heading>
      <Returned step={step} />
    </>
  )
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 empty:hidden">
        {changed.map((part) => (
          <Tag key={part}>{LAB_WORDS.changed[part]}</Tag>
        ))}
        {took.length > 0 && (
          <span className="ml-auto text-meta text-muted-foreground">{LAB_WORDS.took(took)}</span>
        )}
      </div>
      {/* a failure first: the inputs under it can fill the panel */}
      {failed && returned}
      <Heading>{LAB_WORDS.inputs}</Heading>
      <Twice step={step} part="inputs">
        {({ trace }) => (
          <dl className="flex flex-col gap-2">
            {Object.entries(trace.inputs).map(([name, value]) => (
              <div key={name}>
                <dt className="text-meta text-muted-foreground">{name}</dt>
                <dd>
                  <Value of={value} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Twice>
      {!failed && returned}
      <Disclosure
        summary={(open) => (
          <span className="flex items-center gap-1 text-meta font-medium">
            <ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} />
            {LAB_WORDS.code}
          </span>
        )}
        defaultOpen={changed.includes('code')}
      >
        <Twice step={step} part="code">
          {({ code }) => <PythonCode code={code} />}
        </Twice>
      </Disclosure>
    </div>
  )
})

const stepOf = (worker: string, { latest, previous }: Asked) =>
  steps(latest, previous).find((step) => step.worker === worker)

const Returned = ({ step }: { step: Step }) => (
  <Twice step={step} part="output">
    {({ trace }) =>
      trace.error == null ? (
        <Value of={trace.output} />
      ) : (
        <pre className="max-h-64 overflow-auto rounded-md bg-error-container p-3 font-mono text-code break-words whitespace-pre-wrap text-on-error-container">
          {trace.error}
        </pre>
      )
    }
  </Twice>
)

// a part reads twice only where it changed, or where one request never ran it
function Twice({ step, part, children }: { step: Step; part: Reading; children: (side: Side) => ReactNode }) {
  const { latest, previous, changed } = step
  return (
    <Beside
      latest={latest ? children(latest) : <NotReached />}
      previous={previous && (!latest || changed.includes(part)) && children(previous)}
    />
  )
}

const Heading = ({ children }: { children: string }) => (
  <h3 className="text-meta font-medium">{children}</h3>
)

const NotReached = () => (
  <p className="text-meta text-muted-foreground">{LAB_WORDS.notReached}</p>
)

// two readings of one part, side by side where there is the width
function Beside({ latest, previous }: { latest: ReactNode; previous?: ReactNode }) {
  if (!previous) return latest
  return (
    <div className="@container">
      <div className="grid gap-2 @xs:grid-cols-2">
        {[
          { label: LAB_WORDS.previous, content: previous },
          { label: LAB_WORDS.latest, content: latest },
        ].map(({ label, content }) => (
          <div key={label} className="min-w-0">
            <p className="mb-1 text-micro text-muted-foreground">{label}</p>
            {content}
          </div>
        ))}
      </div>
    </div>
  )
}
