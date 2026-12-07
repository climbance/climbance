import { type FormEvent, useState } from 'react'
import ReactMarkdown from 'react-markdown'

import type { components } from '@climb/core'

import { api } from '@/api/client'
import { described, useLoaded } from '@/api/useLoaded'
import { BusyButton } from '@/components/BusyButton'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

type Suggestion = components['schemas']['SuggestionReading']

const FATE_LABELS = {
  accepted: 'Accepted',
  run: 'Run',
  changed: 'Changed',
  rejected: 'Rejected',
}

type Props = {
  sittingId: string
  ended: boolean
  files: () => Record<string, string>
  onInsert: (suggestion: Suggestion) => Promise<void>
  disabled: boolean
}

export function AssistantPanel({ sittingId, ended, files, onInsert, disabled }: Props) {
  const params = { path: { sitting_id: sittingId } }
  const [revision, setRevision] = useState(0)
  const history = useLoaded(
    async (signal) => {
      const [turns, suggestions] = await Promise.all([
        api.GET('/api/sittings/{sitting_id}/assistant', { params, signal }),
        api.GET('/api/sittings/{sitting_id}/suggestions', { params, signal }),
      ])
      if (turns.data && suggestions.data) {
        return { data: { turns: turns.data, suggestions: suggestions.data } }
      }
      return { error: turns.error ?? suggestions.error }
    },
    sittingId,
    `${revision}:${ended}`,
  )
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (ended || pending || !message.trim()) return
    setPending(true)
    setRefused(null)
    try {
      const { data, error } = await api.POST('/api/sittings/{sitting_id}/assistant', {
        params,
        body: { message: message.trim(), files: files() },
      })
      if (data) setMessage('')
      else setRefused(described(error))
      setRevision((one) => one + 1)
    } catch (error) {
      setRefused(described(error))
    } finally {
      setPending(false)
    }
  }

  async function insert(suggestion: Suggestion) {
    setRefused(null)
    try {
      await onInsert(suggestion)
    } catch (error) {
      setRefused(described(error))
    }
  }

  return (
    <div className="min-w-0 space-y-stack">
      {!ended && (
        <p className="text-meta text-muted-foreground">
          The assistant sees your editor files when you send a message. Check its replies before
          using them.
        </p>
      )}
      {history.error && (
        <div className="flex items-center gap-2">
          <ErrorLine>{history.error}</ErrorLine>
          <Button variant="ghost" onClick={history.retry}>
            Retry
          </Button>
        </div>
      )}
      <div aria-live="polite" className="max-h-[48vh] space-y-stack overflow-auto">
        {history.data?.turns.map((turn) => {
          const suggestions = history.data?.suggestions.filter(
            (one) => one.call_id === turn.call_id,
          )
          return (
            <article key={turn.call_id} className="space-y-2 break-words">
              <p className="whitespace-pre-wrap rounded-md bg-muted p-2">{turn.message}</p>
              <div className="prose max-w-none">
                <ReactMarkdown
                  disallowedElements={['img', 'a']}
                  unwrapDisallowed
                  components={{
                    pre({ node, children }) {
                      const suggestion = suggestions?.find(
                        (one) => one.source_line === node?.position?.start.line,
                      )
                      return (
                        <>
                          <pre>{children}</pre>
                          {suggestion?.fate && (
                            <p className="not-prose text-meta">
                              Suggestion: {FATE_LABELS[suggestion.fate]}
                            </p>
                          )}
                          {!ended && suggestion?.code && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="not-prose"
                              disabled={disabled}
                              onClick={() => void insert(suggestion)}
                            >
                              Insert into editor
                            </Button>
                          )}
                        </>
                      )
                    },
                  }}
                >
                  {turn.reply ?? 'The assistant did not answer.'}
                </ReactMarkdown>
              </div>
            </article>
          )
        })}
      </div>
      {!ended && (
        <form onSubmit={send} className="space-y-2">
          <Textarea
            aria-label="Message to assistant"
            placeholder="Ask about your approach or code"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={8000}
            disabled={pending}
          />
          <div className="flex items-center gap-3">
            <BusyButton type="submit" busy={pending} disabled={!message.trim()}>
              Send
            </BusyButton>
            <span aria-live="polite" className="text-meta text-muted-foreground">
              {pending && 'Waiting for the assistant…'}
            </span>
          </div>
        </form>
      )}
      {refused && <ErrorLine>{refused}</ErrorLine>}
    </div>
  )
}
