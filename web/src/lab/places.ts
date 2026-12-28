import { LAB_WORDS } from '@climb/core'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { api, type Lab, type LabPlaces } from '@/api/client'
import { arranged } from '@/lab/arrange'
import type { Drawn, Places } from '@/lab/layout'
import type { Point } from '@/lab/parts'
import { tiersOf } from '@/lab/tiers'

const RETRY = 10_000

// the lab's system as the account holds it
export const systemOf = ({ inputs, workers, connections, output }: Lab): Drawn => ({
  inputs: inputs.map(({ id }) => id),
  workers: Object.fromEntries(workers.map(({ id, code }) => [id, code])),
  connections,
  output,
  names: Object.fromEntries([...inputs, ...workers].map(({ id, name }) => [id, name])),
  takes: Object.fromEntries(workers.map(({ id, inputs }) => [id, inputs])),
})

const placedWhole = (held: LabPlaces, system: Drawn): held is Places =>
  !!held.answer && [...system.inputs, ...Object.keys(system.workers)].every((id) => id in held.parts)

export type Moves = { parts: Places['parts']; answer?: Places['answer'] }
type Save = Moves & { unplaced_only: boolean }

export const over = (held: Places, { parts, answer }: Moves): Places => ({
  parts: { ...held.parts, ...parts },
  answer: answer ?? held.answer,
})

// where the parts of one lab stand. A lab that has no places is given some
// here, once: `web-app/pages/lab/canvas.md`
class Stands {
  shown: Places
  // what the account holds, and the saves it has not confirmed, oldest first
  private held: Places
  private unsaved: Save[] = []
  private confirmed = 0
  private saving = false
  private open = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private listeners = new Set<() => void>()
  private readonly lab: Lab

  constructor(lab: Lab) {
    this.lab = lab
    const system = systemOf(lab)
    if (placedWhole(lab.places, system)) this.held = lab.places
    else {
      const tiers = Object.fromEntries(lab.workers.map(({ id, code }) => [id, tiersOf(code)]))
      const given = arranged(system, LAB_WORDS.answer, tiers)
      const { parts, answer } = lab.places
      this.held = over(given, { parts, answer: answer ?? undefined })
      this.unsaved.push({ ...this.held, unplaced_only: true })
    }
    this.shown = this.held
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  snapshot = () => this.shown

  start = () => {
    this.open = true
    void this.flush()
    return () => {
      this.open = false
      clearTimeout(this.timer)
    }
  }

  move = (moves: Moves) => {
    const last = this.unsaved.at(-1)
    // joins the save still waiting for its turn, so a held key sends few
    if (last && !last.unplaced_only && !(this.saving && this.unsaved.length === 1))
      this.unsaved[this.unsaved.length - 1] = { ...joined(last, moves), unplaced_only: false }
    else this.unsaved.push({ ...moves, unplaced_only: false })
    this.show()
    void this.flush()
  }

  // called before the lab is read again, and the answer with what was read. A
  // read that a save overtook is older than what the account now holds
  rereading = () => {
    const before = this.confirmed
    return (read: LabPlaces) => {
      if (before === this.confirmed) this.hold(read)
    }
  }

  // takes the places of the parts this page has not placed
  gain = ({ parts }: LabPlaces) => this.hold({ parts: { ...parts, ...this.held.parts } })

  // a part the answer lacks keeps its place, since the part can be newer
  private hold({ parts, answer }: LabPlaces) {
    this.held = over(this.held, { parts: parts ?? {}, answer: answer ?? undefined })
    this.show()
  }

  private async flush() {
    if (this.saving) return
    clearTimeout(this.timer)
    this.saving = true
    while (this.unsaved.length > 0) {
      const { data, response } = await api
        .PUT('/api/labs/{lab_id}/places', { params: { path: { lab_id: this.lab.id } }, body: this.unsaved[0] })
        .catch(() => ({ data: undefined, response: null }))
      if (!data && (!response || response.status >= 500)) {
        if (this.open) this.timer = setTimeout(() => void this.flush(), RETRY)
        break
      }
      // a refused save is dropped, and its parts go back
      this.unsaved.shift()
      this.confirmed++
      if (data) this.hold(data)
      else this.show()
    }
    this.saving = false
  }

  private show() {
    const next = this.unsaved.reduce(over, this.held)
    // the same object while nothing moved, so nothing is laid out again
    if (JSON.stringify(next) === JSON.stringify(this.shown)) return
    this.shown = next
    for (const listener of this.listeners) listener()
  }
}

const joined = (one: Moves, next: Moves): Moves => ({
  parts: { ...one.parts, ...next.parts },
  answer: next.answer ?? one.answer,
})

// where the parts of `moves` stand now, or nothing where none would move
export function standing(held: Places, moves: Moves): Moves | null {
  const before: Moves = {
    parts: Object.fromEntries(Object.keys(moves.parts).map((id) => [id, held.parts[id]])),
    ...(moves.answer && { answer: held.answer }),
  }
  const same = (one: Point, other: Point) => one.x === other.x && one.y === other.y
  const still =
    Object.entries(moves.parts).every(([id, at]) => same(at, held.parts[id])) &&
    (!moves.answer || same(moves.answer, held.answer))
  return still ? null : before
}

export function usePlaces(lab: Lab) {
  const [stands] = useState(() => new Stands(lab))
  useEffect(() => stands.start(), [stands])
  return { places: useSyncExternalStore(stands.subscribe, stands.snapshot), move: stands.move, gain: stands.gain, rereading: stands.rereading }
}
