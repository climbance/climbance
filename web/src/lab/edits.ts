import type { Lab } from '@/api/client'
import { keyOf, type Part } from '@/lab/part'

// the author's edits to one lab, saved to the account as they are typed:
// `web-app/pages/lab/README.md`, Saving an edit

export type Editable = Part & { of: 'input' | 'worker' }
type Version = { text: string; version: number }
export type Edited = {
  part: Editable
  text: string
  // what the account held when last heard from
  saved: Version
  // the version another device saved meanwhile, until the author chooses
  conflict?: Version
  // counted up as the text is replaced from outside its editor
  replaced: number
}

export type Account = {
  read: () => Promise<Lab>
  // the new version, or none where another device saved the part first
  save: (lab: string, part: Editable, text: string, version: number) => Promise<number | null>
}

const PAUSE = 1000
const RETRY = 10_000

export class Edits {
  parts: ReadonlyMap<string, Edited>
  // why the last save failed, until one passes
  failed: string | null = null
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private saving: Promise<void> | null = null
  // what this tab stored in the browser, so it removes no other tab's edit
  private written = new Map<string, string>()

  private readonly lab: string
  private readonly account: Account

  constructor(lab: Lab, account: Account) {
    this.lab = lab.id
    this.account = account
    this.parts = new Map(
      versionsOf(lab).map(([part, saved]) => {
        const kept = this.kept(part)
        const held: Edited = { part, text: kept?.text ?? saved.text, saved, replaced: 0 }
        if (kept) this.written.set(this.key(part), kept.text)
        // an edit an earlier visit never saw confirmed, on a version since passed
        const passed = kept && kept.text !== saved.text && kept.version !== saved.version
        return [
          keyOf(part),
          passed ? { ...held, saved: { text: saved.text, version: kept.version }, conflict: saved } : held,
        ]
      }),
    )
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

  // the version of each part the account holds, as the page shows it
  versions() {
    const of = (kind: string) =>
      Object.fromEntries(
        [...this.parts.values()]
          .filter(({ part }) => part.of === kind)
          .map(({ part, saved }) => [part.name, saved.version]),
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

  // what other devices saved, leaving the parts edited here alone
  async refresh() {
    try {
      this.merge(await this.account.read())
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
          this.merge(await this.account.read())
          const now = this.parts.get(keyOf(part))!
          // refused for no newer version, so another try would never end
          if (!now.conflict && now.saved.version === saved.version && now.text !== now.saved.text)
            throw new Error('The lab was replaced. Reload the page.')
          continue
        }
        // typed on meanwhile: the part stays unsaved, on the new version
        this.put({ ...this.parts.get(keyOf(part))!, saved: { text, version } })
      }
      this.fail(null)
    } catch (failure) {
      this.fail(whyFailed(failure))
      this.schedule(RETRY)
    }
  }

  private merge(lab: Lab) {
    if (lab.id !== this.lab) throw new Error('The lab was replaced. Reload the page.')
    for (const [part, saved] of versionsOf(lab)) {
      const held = this.parts.get(keyOf(part))
      if (held) this.put(merged(held, saved))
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

const versionsOf = (lab: Lab): [Editable, Version][] => [
  ...lab.inputs.map(({ name, text, version }): [Editable, Version] => [{ of: 'input', name }, { text, version }]),
  ...lab.workers.map(({ name, code, version }): [Editable, Version] => [
    { of: 'worker', name },
    { text: code, version },
  ]),
]
