import { LAB_WORDS } from '@climb/core'
import { useCallback, useEffect, useRef, useState } from 'react'

import { api, type Lab, type LabPlaces, type LabSystem } from '@/api/client'
import { arranged } from '@/lab/arrange'
import type { Places } from '@/lab/layout'
import { tiersOf } from '@/lab/tiers'

const RETRY = 10_000

const placedWhole = (held: LabPlaces, system: LabSystem): held is Places =>
  !!held.answer && [...system.inputs, ...Object.keys(system.workers)].every((id) => id in held.parts)

// where the lab's parts stand. A lab that has no places is given some here,
// once: `web-app/pages/lab/canvas.md`
export function usePlaces(lab: Lab, system: LabSystem) {
  const [places, setPlaces] = useState<Places>(() => {
    const { parts, answer } = lab.places
    if (placedWhole(lab.places, system)) return lab.places
    const tiers = Object.fromEntries(lab.workers.map(({ id, code }) => [id, tiersOf(code)]))
    const given = arranged(system, LAB_WORDS.answer, tiers)
    return { parts: { ...given.parts, ...parts }, answer: answer ?? given.answer }
  })
  // what the account holds, unless the lab is still to be placed there
  const hear = useCallback(
    (read: LabPlaces) => {
      if (placedWhole(read, system))
        setPlaces((held) => (JSON.stringify(held) === JSON.stringify(read) ? held : read))
    },
    [system],
  )
  const first = useRef(placedWhole(lab.places, system) ? null : places)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let left = false
    async function save() {
      if (!first.current) return
      const { data, response } = await api
        .PUT('/api/labs/{lab_id}/places', {
          params: { path: { lab_id: lab.id } },
          body: { ...first.current, unplaced_only: true },
        })
        .catch(() => ({ data: undefined, response: null }))
      if (data) {
        first.current = null
        // another device may have placed the lab first
        hear(data)
      } else if (!left && (!response || response.status >= 500)) timer = setTimeout(() => void save(), RETRY)
    }
    void save()
    return () => {
      left = true
      clearTimeout(timer)
    }
  }, [lab, hear])
  return { places, hear }
}
