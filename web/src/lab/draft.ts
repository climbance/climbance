import type { LabStarter } from '@/api/client'

// this tab's alone: a closed tab ends it, and no store keeps a draft yet
const KEY = 'climb.lab.system'

// each worker's code and each input's text, by name
export type Draft = { workers: Record<string, string>; inputs: Record<string, string> }

export function opening({ system, inputs }: LabStarter): Draft {
  return {
    workers: system.workers,
    inputs: Object.fromEntries(
      system.inputs.map((name) => {
        const sample = inputs[name] ?? null
        return [name, typeof sample === 'string' ? sample : JSON.stringify(sample, null, 2)]
      }),
    ),
  }
}

// a draft of another system is dropped: its workers may share a name alone
export function draftOf(starter: LabStarter): Draft | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    return kept?.of === JSON.stringify(starter) ? kept.draft : null
  } catch {
    return null
  }
}

export function keepDraft(starter: LabStarter, draft: Draft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ of: JSON.stringify(starter), draft }))
  } catch {
    // a browser refusing storage costs the draft on reload, not the editing
  }
}

// an input is typed as text where its sample is text, and as JSON otherwise
export function inputsOf({ system, inputs }: LabStarter, draft: Draft) {
  const values: LabStarter['inputs'] = {}
  const unreadable: string[] = []
  for (const name of system.inputs) {
    const text = draft.inputs[name] ?? ''
    if (typeof inputs[name] === 'string') values[name] = text
    else
      try {
        values[name] = JSON.parse(text)
      } catch {
        unreadable.push(name)
      }
  }
  return { values, unreadable }
}
