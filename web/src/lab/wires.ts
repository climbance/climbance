import { LAB_WORDS } from '@climb/core'

import { api, type Lab } from '@/api/client'
import { described } from '@/api/useLoaded'
import { whyFailed } from '@/lab/edits'

// the connections of a lab, and the function that answers
export type Wired = { connections: Lab['connections']; output: string | null }
// where a connection ends: an input of a worker, or the answer, with nulls
export type End = { worker: string | null; input: string | null }
export type SourceChange = End & { old: string | null; new: string | null }

const RETRY = 10_000
const MOVED = 409

export const wiredOf = ({ connections, output }: Pick<Lab, 'connections' | 'output'>): Wired => ({
  connections,
  output: output ?? null,
})

export const sameEnd = (one: End, other: End) => one.worker === other.worker && one.input === other.input

export const sourceOf = ({ connections, output }: { connections: Lab['connections']; output?: string | null }, end: End) =>
  (end.worker === null ? output : connections.find((each) => sameEnd(each, end))?.source) ?? null

export const reversed = (changes: SourceChange[]) => changes.map((each) => ({ ...each, old: each.new, new: each.old }))

function over(held: Wired, changes: SourceChange[]): Wired {
  let { connections, output } = held
  for (const { worker, input, new: source } of changes) {
    if (worker === null || input === null) output = source
    else if (source === null) connections = connections.filter((each) => !sameEnd(each, { worker, input }))
    else if (connections.some((each) => sameEnd(each, { worker, input })))
      connections = connections.map((each) => (sameEnd(each, { worker, input }) ? { ...each, source } : each))
    else connections = [...connections, { source, worker, input }]
  }
  return { connections, output }
}

type Save = { changes: SourceChange[]; ended: (refused: string | null) => void; refused: string | null }

// the connections as this page changed them, over those the account holds:
// `web-app/pages/lab/canvas.md`, Pulling a connection
export class Wires {
  private shown: Wired
  private held: Wired
  // the saves the account has not confirmed, oldest first
  private unsaved: Save[] = []
  private confirmed = 0
  // counted up as a part is added or removed, which makes a read of the lab
  // under way older than what the page shows
  reshaped = 0
  private saving: Promise<void> | null = null
  private failed: string | null = null
  private open = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private listeners = new Set<() => void>()
  private readonly lab: string

  constructor(lab: Lab) {
    this.lab = lab.id
    this.shown = this.held = wiredOf(lab)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  snapshot = () => this.shown

  start = () => {
    this.open = true
    return () => {
      this.open = false
      clearTimeout(this.timer)
    }
  }

  // whether each input still has the source the change starts from
  fits = (changes: SourceChange[]) => changes.every((each) => sourceOf(this.shown, each) === each.old)

  // shown at once. Answers why the account refused it, or null once saved
  change(changes: SourceChange[]): Promise<string | null> {
    return new Promise((ended) => {
      this.unsaved.push({ changes, ended, refused: null })
      this.show()
      void this.flush()
    })
  }

  // tries every unsaved change now. Answers why one is not saved, or null
  async settled(): Promise<string | null> {
    const waiting = [...this.unsaved]
    if (waiting.length === 0) {
      await this.saving
      return null
    }
    await this.flush()
    return waiting.find(({ refused }) => refused !== null)?.refused ?? (this.unsaved.length > 0 ? this.failed : null)
  }

  // called before the lab is read again, and the answer with what was read. A
  // read that a save overtook is older than what the account now holds
  rereading = () => {
    const before = this.confirmed
    return (read: Lab) => {
      if (before !== this.confirmed) return
      this.held = wiredOf(read)
      this.show()
    }
  }

  // a change of the lab's parts, after every save made before it and ahead of
  // those made meanwhile. `ask` answers the lab, or null where nothing changed,
  // and `heard` takes it to the page's other parts
  async apart(ask: () => Promise<Lab | null>, heard: (read: Lab) => void) {
    await this.settled()
    while (this.saving) await this.saving
    this.saving = ask().then((read) => {
      if (read) {
        this.reshaped++
        this.confirmed++
        heard(read)
        this.held = wiredOf(read)
        this.show()
      }
      return this.saveAll()
    })
    await this.saving
  }

  private flush(): Promise<void> {
    clearTimeout(this.timer)
    if (this.unsaved.length === 0) return this.saving ?? Promise.resolve()
    this.saving ??= this.saveAll()
    return this.saving
  }

  // clears `saving` in the step that finds nothing left, so a change made next
  // starts a save of its own
  private async saveAll() {
    while (this.unsaved.length > 0) {
      const save = this.unsaved[0]
      try {
        const { data, error, response } = await api.PUT('/api/labs/{lab_id}/connections', {
          params: { path: { lab_id: this.lab } },
          body: bodyOf(save.changes),
        })
        if (!data && response.status >= 500) throw new Error(described(error))
        if (data) this.held = wiredOf(data)
        else save.refused = response.status === MOVED ? LAB_WORDS.rewired : described(error)
      } catch (failure) {
        this.failed = whyFailed(failure)
        if (this.open) this.timer = setTimeout(() => void this.flush(), RETRY)
        this.saving = null
        return
      }
      this.unsaved.shift()
      this.confirmed++
      this.show()
      save.ended(save.refused)
    }
    this.saving = null
  }

  private show() {
    const next = this.unsaved.reduce((held, { changes }) => over(held, changes), this.held)
    // the same object while nothing changed, so nothing is laid out again
    if (JSON.stringify(next) === JSON.stringify(this.shown)) return
    this.shown = next
    for (const listener of this.listeners) listener()
  }
}

export function bodyOf(changes: SourceChange[]) {
  const answer = changes.find(({ worker }) => worker === null)
  return {
    inputs: changes.flatMap(({ worker, input, ...sources }) =>
      worker === null || input === null ? [] : [{ worker, input, ...sources }],
    ),
    ...(answer && { answer: { old: answer.old, new: answer.new } }),
  }
}
