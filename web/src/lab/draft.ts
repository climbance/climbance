// this tab's alone: a closed tab ends it, and no store keeps a draft yet
const KEY = 'climb.lab.draft'

export function draftOf(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function keepDraft(code: string): void {
  try {
    sessionStorage.setItem(KEY, code)
  } catch {
    // a browser refusing storage costs the draft on reload, not the editing
  }
}
