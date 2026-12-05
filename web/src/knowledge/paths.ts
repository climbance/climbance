import { knowledgeModuleSegment } from '@climb/core'

// the knowledge pages' paths, as `web-app/README.md` gives them

export const KNOWLEDGE = '/knowledge'
export function certificationsPath(module: string, open?: string): string {
  return `${modulePath(module)}/certifications${open ? '?' + new URLSearchParams({ open }) : ''}`
}

export function examPath(module: string, cert?: string): string {
  return `${modulePath(module)}/exam${cert ? '?' + new URLSearchParams({ cert }) : ''}`
}

export function placementPath(module: string, topic: string): string {
  return `${examPath(module)}?${new URLSearchParams({ topic })}`
}

/** A lesson's page, at one of its sections where `part` names one. */
export function lessonPath(module: string, slug: string, part = ''): string {
  return `${modulePath(module)}/lessons/${encodeURIComponent(slug)}${part ? `#${part}` : ''}`
}

/** A module's page; `from` names the page its way back returns to, as `?from=` does on a problem. */
export function modulePath(module: string, from?: 'board'): string {
  return `${KNOWLEDGE}/${encodeURIComponent(knowledgeModuleSegment(module))}${from ? `?from=${from}` : ''}`
}

/** A subtopic's page, a step down from its module. */
export function subtopicPath(module: string, sub: string): string {
  return `${KNOWLEDGE}/${encodeURIComponent(knowledgeModuleSegment(module))}/${encodeURIComponent(sub)}`
}
