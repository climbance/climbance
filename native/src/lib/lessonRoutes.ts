import { knowledgeModuleSegment } from '@climb/core';

export function lessonRoute(course: string, slug: string, anchor?: string) {
  return {
    pathname: '/knowledge/[module]/lessons/[slug]' as const,
    params: { module: knowledgeModuleSegment(course), slug, ...(anchor && { anchor }) },
  };
}
