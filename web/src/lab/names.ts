import type { Lab } from '@/api/client'

export type Naming = Readonly<Record<string, string>>
// the name as the account stored it, or why it was refused
type Put = (part: string, name: string) => Promise<{ name: string } | { refused: string }>

const namesOf = (lab: Lab): Naming =>
  Object.fromEntries([...lab.inputs, ...lab.workers].map(({ id, name }) => [id, name]))

// what each part of one lab is called, by its id, as the account holds it
export class Names {
  private shown: Naming
  private confirmed = 0
  // the renames asked for, one after another
  private last: Promise<unknown> = Promise.resolve()
  private listeners = new Set<() => void>()
  private readonly put: Put

  constructor(lab: Lab, put: Put) {
    this.shown = namesOf(lab)
    this.put = put
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  snapshot = () => this.shown

  // why the part was not renamed, or null where it was
  rename(part: string, name: string): Promise<string | null> {
    const done = this.last.then(async () => {
      const now = await this.put(part, name)
      if ('refused' in now) return now.refused
      this.confirmed++
      this.show({ ...this.shown, [part]: now.name })
      return null
    })
    this.last = done
    return done
  }

  // once no rename is under way
  settled = () => this.last

  // called before the lab is read again, and the answer with what was read. A
  // read that a rename overtook is older than what the account now holds
  rereading = () => {
    const before = this.confirmed
    return (read: Lab) => {
      if (before === this.confirmed) this.show(namesOf(read))
    }
  }

  // takes the names of the parts this page has not heard of
  gain(read: Lab) {
    this.confirmed++
    this.show({ ...namesOf(read), ...this.shown })
  }

  private show(next: Naming) {
    // the same object while no name changed, so nothing is laid out again
    if (JSON.stringify(next) === JSON.stringify(this.shown)) return
    this.shown = next
    for (const listener of this.listeners) listener()
  }
}
