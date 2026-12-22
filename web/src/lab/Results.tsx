import { LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'
import { memo, type ReactNode } from 'react'

import { Disclosure } from '@/components/Disclosure'
import { PythonCode } from '@/components/PythonCode'
import { Tag } from '@/components/Tag'
import { steps, type Answered, type Side, type Step } from '@/lab/compare'
import { Value } from '@/lab/Value'
import { cn } from '@/lib/utils'

// what the latest request did, beside the one before it. Memoised: the page
// renders on every keystroke, and an output can be long
export const Results = memo(function Results({
  latest,
  previous,
}: {
  latest: Answered
  previous?: Answered
}) {
  const answer = ({ run }: Answered) =>
    run.error == null ? (
      <Value of={run.output} />
    ) : (
      <p className="text-meta text-destructive">{LAB_WORDS.noAnswer}</p>
    )
  const moved =
    previous !== undefined &&
    JSON.stringify([latest.run.output, latest.run.error]) !==
      JSON.stringify([previous.run.output, previous.run.error])
  return (
    <div className="flex flex-col gap-section">
      <section aria-label={LAB_WORDS.answer} className="flex flex-col gap-2">
        <h3 className="text-title font-semibold">{LAB_WORDS.answer}</h3>
        <Beside latest={answer(latest)} previous={moved && answer(previous)} />
      </section>
      <section aria-label={LAB_WORDS.operations} className="flex flex-col gap-stack">
        <h3 className="text-title font-semibold">{LAB_WORDS.operations}</h3>
        <ol className="flex flex-col gap-section">
          {steps(latest, previous).map((step) => (
            // a request's own key, so the code opens where this edit changed it
            <Operation key={`${latest.at}:${step.worker}`} step={step} />
          ))}
        </ol>
      </section>
    </div>
  )
})

function Operation({ step }: { step: Step }) {
  const { worker, latest, previous, changed } = step
  const took = [previous, latest]
    .map((side) => side?.trace.simulated_seconds)
    .filter((each) => each != null)
  // a part reads twice only where it changed, or where one request never ran it
  const beside = (part: 'code' | 'inputs' | 'output', draw: (side: Side) => ReactNode) => (
    <Beside
      latest={latest ? draw(latest) : <NotReached />}
      previous={previous && (!latest || changed.includes(part)) && draw(previous)}
    />
  )
  return (
    <li aria-label={worker} className="flex flex-col gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-body font-semibold">{worker}</h4>
        {changed.map((part) => (
          <Tag key={part}>{LAB_WORDS.changed[part]}</Tag>
        ))}
        <span className="ml-auto text-meta text-muted-foreground">
          {took.length > 0 && LAB_WORDS.took(took)}
        </span>
      </div>
      <Disclosure
        summary={(open) => (
          <span className="flex items-center gap-1 text-meta font-medium">
            <ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} />
            {LAB_WORDS.code}
          </span>
        )}
        defaultOpen={changed.includes('code')}
      >
        {beside('code', ({ code }) => (
          <PythonCode code={code} />
        ))}
      </Disclosure>
      <Heading>{LAB_WORDS.inputs}</Heading>
      {beside('inputs', ({ trace }) => (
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
      ))}
      <Heading>{LAB_WORDS.output}</Heading>
      {beside('output', ({ trace }) =>
        trace.error == null ? (
          <Value of={trace.output} />
        ) : (
          <pre className="max-h-64 overflow-auto rounded-md bg-error-container p-3 font-mono text-code break-words whitespace-pre-wrap text-on-error-container">
            {trace.error}
          </pre>
        ),
      )}
    </li>
  )
}

const Heading = ({ children }: { children: string }) => (
  <h5 className="text-meta font-medium">{children}</h5>
)

const NotReached = () => (
  <p className="text-meta text-muted-foreground">{LAB_WORDS.notReached}</p>
)

// two readings of one part, side by side where the pane is wide enough
function Beside({ latest, previous }: { latest: ReactNode; previous?: ReactNode }) {
  if (!previous) return latest
  return (
    <div className="@container">
      <div className="grid gap-2 @lg:grid-cols-2">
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
