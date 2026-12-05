import type { Course, DrillScope } from '@climb/core'

import { modulePath } from '@/knowledge/paths'

// a filtered queue's choices, carried in its URL: `web-app/pages/knowledge/queue/`

export function studyPath(scope: DrillScope): string {
  const path = `${modulePath(scope.course)}/study`
  const q = new URLSearchParams()
  if (scope.topic) q.set('topic', scope.topic)
  if (scope.sub) q.set('sub', scope.sub)
  if (scope.kind) q.set('kind', scope.kind)
  if (scope.due) q.set('due', '1')
  return q.size ? `${path}?${q}` : path
}

/** Resolve the topic, subtopic and question filters within the module named by the route. */
export function filteredScope(q: URLSearchParams, c: Course): DrillScope {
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
