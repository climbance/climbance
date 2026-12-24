import type { Lab, LabRequest } from '@/api/client'

// each worker's code and each input's text, by name
export type Draft = { workers: Record<string, string>; inputs: Record<string, string> }

// the code and the inputs the last answered request ran
export type Ran = { workers: Record<string, string>; inputs: LabRequest['inputs'] }

const key = (lab: string) => `climb.lab.ran.${lab}`

// kept in this tab, so a reload marks the same edits. Before a request, the lab
// as the tab first opened it
export function ranOf(lab: Lab): Ran {
  try {
    const kept = JSON.parse(sessionStorage.getItem(key(lab.id)) ?? 'null')
    if (kept?.workers && kept.inputs) return kept
  } catch {
    // read as none
  }
  const opened = {
    workers: Object.fromEntries(lab.workers.map(({ name, code }) => [name, code])),
    inputs: Object.fromEntries(lab.inputs.map(({ name, text }) => [name, text])),
  }
  return { workers: opened.workers, inputs: inputsOf(lab, opened).values }
}

export function keepRan(lab: string, ran: Ran): void {
  try {
    sessionStorage.setItem(key(lab), JSON.stringify(ran))
  } catch {
    // a browser refusing storage costs the marks on reload
  }
}

// an input is typed as text or as JSON, by its kind
export function inputsOf(lab: Lab, draft: Draft) {
  const values: LabRequest['inputs'] = {}
  const unreadable: string[] = []
  for (const { name, kind } of lab.inputs) {
    const text = draft.inputs[name]
    if (kind === 'text') values[name] = text
    else
      try {
        values[name] = JSON.parse(text)
      } catch {
        unreadable.push(name)
      }
  }
  return { values, unreadable }
}
