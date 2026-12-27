import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { api } from '@/api/client'
import { described } from '@/api/useLoaded'
import { LAB_PATH } from '@/lib/navSections'

export type Starting = ReturnType<typeof useStarting>

// creates a lab from a scenario and opens it. `busy` is the scenario whose lab
// is being created
export function useStarting() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  // set at once, where a second press can come before the render
  const running = useRef(false)
  // a scenario's id for the creation, kept until its answer arrives: a repeated
  // press then opens the lab a lost answer made
  const ids = useRef(new Map<string, string>())

  async function start(scenario: string) {
    if (running.current) return
    running.current = true
    setBusy(scenario)
    setFailed(null)
    const id = ids.current.get(scenario) ?? crypto.randomUUID()
    ids.current.set(scenario, id)
    try {
      const { data, error } = await api.POST('/api/labs', { body: { scenario, client_id: id } })
      if (data) return await navigate(`${LAB_PATH}/${data.id}`)
      setFailed(described(error))
    } catch (reason) {
      setFailed(described(reason))
    } finally {
      running.current = false
      setBusy(null)
    }
  }

  return { busy, failed, start }
}
