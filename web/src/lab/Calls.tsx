import { LAB_WORDS } from '@climb/core'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'

import { api, type ModelCall } from '@/api/client'
import { described } from '@/api/useLoaded'
import { Disclosure } from '@/components/Disclosure'
import { ErrorLine } from '@/components/ErrorLine'
import { tokensOf } from '@/lab/answered'
import { whyFailed } from '@/lab/edits'
import { Written } from '@/lab/Value'
import { cn } from '@/lib/utils'

// the calls one function made to a model, in order. The request holds none of
// their texts: `web-app/pages/lab/model-calls.md`
export function Calls({ calls, lab, request }: { calls: ModelCall[]; lab: string; request: string }) {
  return (
    <ol className="flex flex-col divide-y rounded-md border">
      {calls.map((call, index) => (
        <li key={call.id}>
          <Disclosure
            className="px-2 py-1.5"
            summary={(open) => (
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 text-meta tabular-nums">
                <span className="flex items-center gap-1 font-medium">
                  <ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} />
                  {LAB_WORDS.call(index + 1, call.tier)}
                </span>
                {call.state !== 'answered' && (
                  <span className={call.state === 'failed' ? 'text-destructive' : undefined}>
                    {LAB_WORDS.callState[call.state]}
                  </span>
                )}
                <span className="text-muted-foreground">{LAB_WORDS.took(call.due - call.sent)}</span>
                {call.state !== 'waiting' && <span className="text-muted-foreground">{used(call)}</span>}
              </span>
            )}
          >
            <Opened call={call} lab={lab} request={request} />
          </Disclosure>
        </li>
      ))}
    </ol>
  )
}

function used(call: ModelCall) {
  const tokens = tokensOf(call)
  return tokens ? LAB_WORDS.tokens(tokens.input, tokens.output) : LAB_WORDS.tokensUnknown
}

type Texts = { prompt: string; expects: true | Record<string, unknown> | null; reply: string | null; real_seconds: number | null }

function Opened({ call, lab, request }: { call: ModelCall; lab: string; request: string }) {
  const [texts, setTexts] = useState<Texts | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const { id, state } = call
  // read again as the reply falls due
  useEffect(() => {
    let current = true
    const read = async () => {
      try {
        const { data, error } = await api.GET('/api/labs/{lab_id}/requests/{request_id}/calls/{call_id}', {
          params: { path: { lab_id: lab, request_id: request, call_id: id } },
        })
        if (!current) return
        if (data) setTexts(data)
        setFailure(data ? null : described(error))
      } catch (thrown) {
        if (current) setFailure(whyFailed(thrown))
      }
    }
    void read()
    return () => {
      current = false
    }
  }, [lab, request, id, state])
  return (
    <div className="flex flex-col gap-2 p-2 pt-0">
      <p className="text-meta break-words text-muted-foreground">
        {[call.model, texts?.real_seconds != null && LAB_WORDS.realWait(texts.real_seconds)].filter(Boolean).join(' · ')}
      </p>
      {failure !== null && <ErrorLine>{failure}</ErrorLine>}
      {call.error != null && (
        <>
          <Title>{LAB_WORDS.callError}</Title>
          <ErrorLine>{call.error}</ErrorLine>
        </>
      )}
      {texts === null ? (
        failure === null && <p className="text-meta text-muted-foreground">{LAB_WORDS.loadingCall}</p>
      ) : (
        <>
          <Title>{LAB_WORDS.prompt}</Title>
          <Written of={texts.prompt} indent={false} />
          {texts.expects !== null && (
            <>
              <Title>{LAB_WORDS.asked}</Title>
              {texts.expects === true ? (
                <p className="text-meta">{LAB_WORDS.anyJson}</p>
              ) : (
                <Written of={JSON.stringify(texts.expects, null, 2)} indent={false} />
              )}
            </>
          )}
          {texts.reply !== null && (
            <>
              <Title>{LAB_WORDS.reply}</Title>
              <Written of={texts.reply} />
            </>
          )}
        </>
      )}
    </div>
  )
}

const Title = ({ children }: { children: string }) => <h4 className="text-meta font-medium">{children}</h4>
