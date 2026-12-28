import type { Lab, LabRequest } from '@/api/client'

// each worker's code and each input's text, by id
export type Draft = { workers: Record<string, string>; inputs: Record<string, string> }

// the inputs whose value differs from the one given, as typed and as they would
// be typed for it
export function retyped(lab: Lab, texts: Draft['inputs'], given: LabRequest['inputs']) {
  const { values } = inputsOf(lab, { workers: {}, inputs: texts })
  return lab.inputs
    .filter(({ id }) => id in given && JSON.stringify(values[id]) !== JSON.stringify(given[id]))
    .map(({ id, kind }) => {
      const value = given[id]
      const after = kind === 'text' && typeof value === 'string' ? value : JSON.stringify(value, null, 2)
      return { id, before: texts[id], after }
    })
}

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
