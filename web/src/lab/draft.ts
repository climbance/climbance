import type { Lab, LabRequest } from '@/api/client'

// each worker's code and each input's text, by name
export type Draft = { workers: Record<string, string>; inputs: Record<string, string> }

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
