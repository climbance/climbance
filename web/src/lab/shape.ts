export type Shape = 'text' | 'record' | 'list' | 'number' | 'other'

// read from the value itself, never from a declared type
export function shapeOf(value: unknown): Shape {
  if (typeof value === 'string') return 'text'
  if (typeof value === 'number') return 'number'
  if (Array.isArray(value)) return 'list'
  return typeof value === 'object' && value !== null ? 'record' : 'other'
}
