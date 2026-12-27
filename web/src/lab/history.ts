// one change on the canvas, by the name its undo is offered under
export type Change = { name: string; undo: () => void; redo: () => void }

const KEPT = 100
const PAUSE = 1000

// the changes this page made on the canvas, of every kind, until it closes:
// `web-app/pages/lab/canvas.md`, Undoing a change
export class History {
  private past: Change[] = []
  private future: Change[] = []
  // the run the latest change belongs to, and when it was made
  private run: { of: string; at: number } | null = null
  private listeners = new Set<() => void>()
  private next: { undo: string | null; redo: string | null } = { undo: null, redo: null }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  snapshot = () => this.next

  // made already. Changes of one `run`, each soon after the last, are undone
  // as one
  did(change: Change, run?: string) {
    const last = this.past.at(-1)
    const joins = last && run !== undefined && this.run?.of === run && Date.now() - this.run.at < PAUSE
    if (joins) this.past[this.past.length - 1] = { ...change, undo: last.undo }
    else this.past = [...this.past, change].slice(-KEPT)
    this.future = []
    this.run = run === undefined ? null : { of: run, at: Date.now() }
    this.tell()
  }

  undo = () => {
    const change = this.past.pop()
    if (!change) return
    this.future.push(change)
    this.run = null
    change.undo()
    this.tell()
  }

  redo = () => {
    const change = this.future.pop()
    if (!change) return
    this.past.push(change)
    change.redo()
    this.tell()
  }

  private tell() {
    this.next = { undo: this.past.at(-1)?.name ?? null, redo: this.future.at(-1)?.name ?? null }
    for (const listener of this.listeners) listener()
  }
}
