// one change on the canvas, by the name its undo is offered under. A step the
// account can refuse answers whether it was taken. One that answers false at
// once can never be, and its change is dropped
type Step = () => void | false | Promise<boolean>
// `ends`: taking it back or making it again would end a running check
export type Change = { name: string; undo: Step; redo: Step; ends?: boolean }

const KEPT = 100
const PAUSE = 1000

// the changes this page made on the canvas, of every kind, until it closes:
// `web-app/pages/lab/canvas.md`, Undoing a change
export class History {
  private past: Change[] = []
  private future: Change[] = []
  // the run the latest change belongs to, and when it was made
  private run: { of: string; at: number } | null = null
  private stepping = false
  // counted up as a change is made
  private made = 0
  private listeners = new Set<() => void>()
  private asks = (go: () => void) => go()
  private next: { undo: string | null; redo: string | null } = { undo: null, redo: null }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  snapshot = () => this.next

  // `asks` hears a step that would end a check, and runs it or not
  guard(asks: (go: () => void) => void) {
    this.asks = asks
  }

  // made already. Changes of one `run`, each soon after the last, are undone
  // as one
  did(change: Change, run?: string) {
    const last = this.past.at(-1)
    const joins = last && run !== undefined && this.run?.of === run && Date.now() - this.run.at < PAUSE
    if (joins) this.past[this.past.length - 1] = { ...change, undo: last.undo }
    else this.past = [...this.past, change].slice(-KEPT)
    this.future = []
    this.made++
    this.run = run === undefined ? null : { of: run, at: Date.now() }
    this.tell()
  }

  // the account refused it, so there is nothing to undo or redo
  drop(change: Change) {
    this.past = this.past.filter((each) => each !== change)
    this.future = this.future.filter((each) => each !== change)
    this.tell()
  }

  undo = () => this.step('undo')
  redo = () => this.step('redo')

  private step(way: 'undo' | 'redo') {
    const change = (way === 'undo' ? this.past : this.future).at(-1)
    // one at a time, so each starts from where the last one ended
    if (!change || this.stepping) return
    if (change.ends) this.asks(() => this.take(change, way))
    else this.take(change, way)
  }

  private take(change: Change, way: 'undo' | 'redo') {
    this.run = null
    const taken = change[way]()
    if (taken === false) return this.drop(change)
    if (!taken) return this.turn(change, way)
    this.stepping = true
    const { made } = this
    void taken.then((done) => {
      this.stepping = false
      // a refused step stays to be tried again
      if (done) this.turn(change, way, made === this.made)
    })
  }

  // a change made meanwhile leaves nothing to redo
  private turn(change: Change, way: 'undo' | 'redo', latest = true) {
    if (way === 'undo') {
      this.past = this.past.filter((each) => each !== change)
      if (latest) this.future.push(change)
    } else if (latest) {
      this.future.pop()
      this.past.push(change)
    }
    this.tell()
  }

  private tell() {
    this.next = { undo: this.past.at(-1)?.name ?? null, redo: this.future.at(-1)?.name ?? null }
    for (const listener of this.listeners) listener()
  }
}
