import type { Lab, LabRequest } from '@/api/client'

// each worker's code and each input's text, by id
export type Draft = { workers: Record<string, string>; inputs: Record<string, string> }

// an input is typed as text or as JSON, by its kind
export function inputsOf(lab: Lab, draft: Draft) {
  const values: LabRequest['inputs'] = {}
  const unreadable: string[] = []
  for (const { id, kind } of lab.inputs) {
    const text = draft.inputs[id]
    if (kind === 'text') values[id] = text
    else
      try {
        values[id] = JSON.parse(text)
      } catch {
        unreadable.push(id)
      }
  }
  return { values, unreadable }
}
