import type { Lab } from '@/api/client'
import { keyOf, type Part } from '@/lab/part'

// the author's edits to one lab, saved to the account as they are typed. A
// function's edits stay in its draft until they are applied:
// `web-app/pages/lab/README.md`, Saving an edit

export type Editable = Part & { of: 'input' | 'worker' }
type Version = { text: string; version: number }
// the code requests run, and its inputs
export type Applied = { text: string; revision: number; inputs: Lab['workers'][number]['inputs'] }
export type Edited = {
  part: Editable
  text: string
  // what the account held when last heard from
  saved: Version
  // the code requests run, for a function. Its draft is `saved`
  applied?: Applied
  // the version another device saved meanwhile, until the author chooses
  conflict?: Version
  // counted up as the text is replaced from outside its editor
  replaced: number
}

export type Account = {
  read: (lab: string) => Promise<Lab>
  // the new version, or none where another device saved the part first
  save: (lab: string, part: Editable, text: string, version: number) => Promise<number | null>
  // applies a function's saved draft, of this version, over the revision the
  // page shows. None where another device changed the function first
  apply: (lab: string, part: Editable, version: number, revision: number) => Promise<Applied | { refused: string } | null>
}

// how an apply ended. A refusal is of the code `text`
export type Applying =
  | { ended: 'applied' | 'conflict' | 'moved' }
  | { ended: 'refused'; why: string; text: string }
  | { ended: 'failed'; why: string }

const PAUSE = 1000
const RETRY = 10_000

export class Edits {
  parts: ReadonlyMap<string, Edited>
  // why the last save failed, until one passes
  failed: string | null = null
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private saving: Promise<void> | null = null
  private applying = new Map<string, Promise<Applying>>()
  // counts the applies confirmed, and holds the count at each function's last
  private applies = 0
  private appliedAt = new Map<string, number>()
  // what this tab stored in the browser, so it removes no other tab's edit
  private written = new Map<string, string>()

  private readonly lab: string
  private readonly account: Account

  constructor(lab: Lab, account: Account) {
    this.lab = lab.id
    this.account = account
    this.parts = new Map(versionsOf(lab).map((each) => [keyOf(each[0]), this.opened(...each)]))
  }

  private opened(part: Editable, saved: Version, applied?: Applied): Edited {
    const kept = this.kept(part)
    const held: Edited = { part, text: kept?.text ?? saved.text, saved, applied, replaced: 0 }
    if (kept) this.written.set(this.key(part), kept.text)
    // an edit an earlier visit never saw confirmed, on a version since passed
    const passed = kept && kept.text !== saved.text && kept.version !== saved.version
    return passed ? { ...held, saved: { text: saved.text, version: kept.version }, conflict: saved } : held
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  snapshot = () => this.parts

  // saves what an earlier visit left, and stops with the page
  start() {
    const seen = () => {
      if (document.visibilityState === 'visible') void this.refresh()
      else void this.flush()
    }
    const online = () => void this.flush()
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', online)
    if (this.unsaved().length > 0) this.schedule(0)
    return () => {
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('online', online)
      clearTimeout(this.timer)
      void this.flush().finally(() => clearTimeout(this.timer))
    }
  }

  edit(part: Editable, text: string) {
    const held = this.parts.get(keyOf(part))
    if (!held || held.text === text) return
    this.put({ ...held, text })
    this.schedule(PAUSE)
  }

  choose(part: Editable, mine: boolean) {
    const held = this.parts.get(keyOf(part))
    if (!held?.conflict) return
    const { conflict, ...rest } = held
    this.put(
      mine
        ? { ...rest, saved: conflict }
        : { ...rest, saved: conflict, text: conflict.text, replaced: held.replaced + 1 },
    )
    if (mine) this.schedule(0)
  }

  // the revision of each function and the version of each input a request would
  // run, as the page shows them
  versions() {
    const of = (kind: string) =>
      Object.fromEntries(
        [...this.parts.values()]
          .filter(({ part }) => part.of === kind)
          .map(({ part, saved, applied }) => [part.id, applied?.revision ?? saved.version]),
      )
    return { workers: of('worker'), inputs: of('input') }
  }

  status = ({ text, saved, conflict }: Edited): 'saved' | 'saving' | 'unsaved' | null => {
    if (conflict) return null
    if (text === saved.text) return 'saved'
    return this.failed === null ? 'saving' : 'unsaved'
  }

  conflicts = () => [...this.parts.values()].filter((each) => each.conflict)

  // every unsaved part, one at a time. A second call joins the one running
  flush(): Promise<void> {
    clearTimeout(this.timer)
    this.saving ??= this.saveAll().finally(() => (this.saving = null))
    return this.saving
  }

  // makes the function's draft the code requests run. A second call waits for
  // the first, and applies what was typed since
  async apply(part: Editable): Promise<Applying> {
    const key = keyOf(part)
    while (this.applying.has(key)) await this.applying.get(key)
    const run = this.applyOne(part).finally(() => this.applying.delete(key))
    this.applying.set(key, run)
    return run
  }

  // once nothing typed into the part is on its way to the account
  async settled(part: Editable) {
    await this.flush()
    await this.applying.get(keyOf(part))
  }

  private async applyOne(part: Editable): Promise<Applying> {
    await this.flush()
    const held = this.parts.get(keyOf(part))
    // removed on another device
    if (!held) return { ended: 'moved' }
    const { text, saved, applied, conflict } = held
    if (conflict) return { ended: 'conflict' }
    if (!applied || (saved.text === applied.text && saved.text === text)) return { ended: 'applied' }
    // typed on during the save is no failure: the draft saved is applied
    if (saved.text !== text && this.failed !== null) return { ended: 'failed', why: this.failed }
    try {
      const now = await this.account.apply(this.lab, part, saved.version, applied.revision)
      if (now === null) {
        await this.refresh()
        return { ended: this.parts.get(keyOf(part))?.conflict ? 'conflict' : 'moved' }
      }
      if ('refused' in now) return { ended: 'refused', why: now.refused, text: saved.text }
      const after = this.parts.get(keyOf(part))
      if (!after) return { ended: 'moved' }
      this.appliedAt.set(keyOf(part), ++this.applies)
      this.put({ ...after, applied: now })
      return { ended: 'applied' }
    } catch (failure) {
      return { ended: 'failed', why: whyFailed(failure) }
    }
  }

  // what other devices saved, leaving the parts edited here alone
  async refresh() {
    try {
      await this.reread()
    } catch {
      return // the next save says why
    }
    if (this.unsaved().length > 0) await this.flush()
  }

  private async saveAll() {
    try {
      let next: Edited | undefined
      while ((next = this.unsaved()[0])) {
        const { part, text, saved } = next
        const version = await this.account.save(this.lab, part, text, saved.version)
        if (version === null) {
          await this.reread()
          const now = this.parts.get(keyOf(part))
          if (!now) continue
          // refused for no newer version, so another try would never end
          if (!now.conflict && now.saved.version === saved.version && now.text !== now.saved.text)
            throw new Error('The lab was replaced. Reload the page.')
          continue
        }
        // typed on meanwhile: the part stays unsaved, on the new version
        const now = this.parts.get(keyOf(part))
        if (now) this.put({ ...now, saved: { text, version } })
      }
      this.fail(null)
    } catch (failure) {
      this.fail(whyFailed(failure))
      this.schedule(RETRY)
    }
  }

  // called before the lab is asked for, and the answer with what was read. It
  // keeps the code of a function applied meanwhile, which the read can lack
  rereading() {
    const before = this.applies
    return (lab: Lab) => this.hear(lab, before)
  }

  private async reread() {
    const hear = this.rereading()
    hear(await this.account.read(this.lab))
  }

  // the lab as the account holds it, with the parts added and removed since
  private hear(lab: Lab, before: number) {
    const read = versionsOf(lab)
    const keys = new Set(read.map(([part]) => keyOf(part)))
    if ([...this.parts.keys()].some((key) => !keys.has(key))) {
      this.parts = new Map([...this.parts].filter(([key]) => keys.has(key)))
      this.tell()
    }
    for (const [part, saved, applied] of read) {
      const held = this.parts.get(keyOf(part))
      if (!held) {
        this.put(this.opened(part, saved, applied))
        continue
      }
      const passed = (this.appliedAt.get(keyOf(part)) ?? 0) > before
      this.put({ ...merged(held, saved), applied: passed ? held.applied : applied })
    }
  }

  private unsaved = () =>
    [...this.parts.values()].filter((each) => !each.conflict && each.text !== each.saved.text)

  private schedule(delay: number) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), delay)
  }

  private fail(why: string | null) {
    if (this.failed === why) return
    this.failed = why
    // a new map, so a reader of the snapshot renders the failure
    this.parts = new Map(this.parts)
    this.tell()
  }

  private put(next: Edited) {
    if (this.parts.get(keyOf(next.part)) === next) return
    this.parts = new Map(this.parts).set(keyOf(next.part), next)
    this.keep(next)
    this.tell()
  }

  private tell() {
    for (const listener of this.listeners) listener()
  }

  // a key per part, so two tabs editing two parts keep both. By lab, which
  // belongs to one user of this browser
  private key = (part: Part) => `climb.lab.unsaved.${this.lab}.${keyOf(part)}`

  private kept(part: Part): Version | null {
    try {
      const kept = JSON.parse(localStorage.getItem(this.key(part)) ?? 'null')
      return typeof kept?.text === 'string' && typeof kept.version === 'number' ? kept : null
    } catch {
      return null
    }
  }

  private keep({ part, text, saved, conflict }: Edited) {
    try {
      const key = this.key(part)
      if (text !== saved.text || conflict) {
        localStorage.setItem(key, JSON.stringify({ text, version: saved.version }))
        this.written.set(key, text)
      } else if (this.written.has(key)) {
        if (this.kept(part)?.text === this.written.get(key)) localStorage.removeItem(key)
        this.written.delete(key)
      }
    } catch {
      // a browser refusing storage costs an unsaved edit on reload
    }
  }
}

// a TypeError is a request that lost its connection
export const whyFailed = (failure: unknown) =>
  failure instanceof TypeError ? 'Connect to the internet and try again.' : (failure as Error).message

// the part, once the account is heard to hold `saved`
function merged(held: Edited, saved: Version): Edited {
  // read before a save that has since been confirmed
  if (saved.version < held.saved.version) return held
  if (held.text === saved.text) return { ...held, saved, conflict: undefined }
  if (held.saved.version === saved.version) return { ...held, saved }
  if (held.text === held.saved.text && !held.conflict)
    return { ...held, text: saved.text, saved, replaced: held.replaced + 1 }
  return { ...held, conflict: saved }
}

const versionsOf = (lab: Lab): [Editable, Version, Applied?][] => [
  ...lab.inputs.map(({ id, text, version }): [Editable, Version] => [{ of: 'input', id }, { text, version }]),
  ...lab.workers.map(({ id, code, worker_revision, inputs, draft, draft_version }): [Editable, Version, Applied] => [
    { of: 'worker', id },
    { text: draft, version: draft_version },
    { text: code, revision: worker_revision, inputs },
  ]),
]
