import { type Catalog, type DrillScope } from '@climb/core'

// a filtered queue's choices, carried in its URL: `web-app/pages/knowledge/queue/`

export function filteredQuery(scope: DrillScope, path = '/knowledge/queue'): string {
  const q = new URLSearchParams({ mode: 'filtered', module: scope.course })
  if (scope.topic) q.set('topic', scope.topic)
  if (scope.sub) q.set('sub', scope.sub)
  if (scope.kind) q.set('kind', scope.kind)
  if (scope.due) q.set('due', '1')
  return `${path}?${q}`
}

/**
 * The choices a URL carries, degraded as a focus is: an unknown topic keeps
 * the module, an unknown subtopic keeps the topic. Null where the module is
 * not one the user reads. Older level parameters have no effect.
 */
export function filteredScope(q: URLSearchParams, catalog: Catalog): DrillScope | null {
  const c = catalog.courses.find((x) => x.slug === q.get('module'))
  if (!c) return null
  const t = c.topics.find((x) => x.slug === q.get('topic'))
  const sub = t && t.subs.includes(q.get('sub') ?? '') ? q.get('sub') : null
  const kind = q.get('kind')
  return {
    course: c.slug,
    topic: t?.slug ?? null,
    sub,
    kind: kind && c.kinds.includes(kind) ? kind : null,
    due: q.get('due') === '1',
  }
}
