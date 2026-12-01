import { type FormEvent, useState } from 'react'
import ReactMarkdown from 'react-markdown'

import { api } from '@/api/client'
import { described, useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

type Props = {
  sittingId: string
  ended: boolean
  files: () => Record<string, string>
}

export function AssistantPanel({ sittingId, ended, files }: Props) {
  const params = { path: { sitting_id: sittingId } }
  const [revision, setRevision] = useState(0)
  const history = useLoaded(
    (signal) => api.GET('/api/sittings/{sitting_id}/assistant', { params, signal }),
    sittingId,
    revision,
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

  return (
    <aside aria-label="Assistant" className="min-w-0 space-y-stack rounded-lg border p-4">
      <h2 className="font-semibold">Assistant</h2>
      <p className="text-meta text-muted-foreground">
        The assistant sees your editor files when you send a message. Check its replies before using
        them.
      </p>
      {history.error && (
        <div className="flex items-center gap-2">
          <ErrorLine>{history.error}</ErrorLine>
          <Button variant="ghost" onClick={history.retry}>
            Retry
          </Button>
        </div>
      )}
      <div aria-live="polite" className="max-h-[48vh] space-y-stack overflow-auto">
        {history.data?.map((turn) => (
          <article key={turn.call_id} className="space-y-2 break-words">
            <p className="whitespace-pre-wrap rounded-md bg-muted p-2">{turn.message}</p>
            <div className="prose max-w-none">
              <ReactMarkdown disallowedElements={['img', 'a']} unwrapDisallowed>
                {turn.reply ?? 'The assistant did not answer.'}
              </ReactMarkdown>
            </div>
          </article>
        ))}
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
          <Button type="submit" disabled={pending || !message.trim()}>
            {pending ? 'Waiting for assistant…' : 'Send'}
          </Button>
        </form>
      )}
      {refused && <ErrorLine>{refused}</ErrorLine>}
    </aside>
  )
}
