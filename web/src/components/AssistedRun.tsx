import { type FormEvent, useState } from 'react'

import type { components } from '@climb/core'
import { api } from '@/api/client'
import { described } from '@/api/useLoaded'
import { BusyButton } from '@/components/BusyButton'
import { ErrorLine } from '@/components/ErrorLine'
import { Input } from '@/components/ui/input'

export function AssistedRun({
  sittingId,
  code,
  disabled,
}: {
  sittingId: string
  code: () => string
  disabled: boolean
}) {
  const [args, setArgs] = useState('')
  const [running, setRunning] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const [result, setResult] = useState<components['schemas']['RunReading'] | null>(null)

  async function run(event: FormEvent) {
    event.preventDefault()
    if (running || disabled) return
    setRefused(null)
    setResult(null)
    let parsed: unknown
    try {
      parsed = JSON.parse(args)
    } catch {
      setRefused('Enter the arguments as a JSON array.')
      return
    }
    if (!Array.isArray(parsed)) {
      setRefused('Enter the arguments as a JSON array.')
      return
    }
    setRunning(true)
    try {
      const { data, error } = await api.POST('/api/sittings/{sitting_id}/runs', {
        params: { path: { sitting_id: sittingId } },
        body: { code: code(), args: parsed },
      })
      if (data) setResult(data)
      else setRefused(described(error))
    } catch (error) {
      setRefused(described(error))
    } finally {
      setRunning(false)
    }
  }

  return (
    <form onSubmit={run} className="space-y-2">
      <label htmlFor="run-args" className="text-meta">
        Arguments as a JSON array
      </label>
      <div className="flex gap-2">
        <Input
          id="run-args"
          value={args}
          onChange={(event) => setArgs(event.target.value)}
          placeholder="[]"
        />
        <BusyButton
          type="submit"
          variant="outline"
          busy={running}
          disabled={disabled || !args.trim()}
        >
          Run
        </BusyButton>
      </div>
      {refused && <ErrorLine>{refused}</ErrorLine>}
      {result && (
        <output className="block whitespace-pre-wrap break-words text-meta">
          {result.outcome === 'returned'
            ? JSON.stringify(result.value)
            : (result.error ?? result.outcome)}
        </output>
      )}
    </form>
  )
}
