
const knowledgeModules = [
  ['ai-eng', 'ai-engineering'],
  ['sys-design', 'system-design'],
  ['algo', 'algorithms'],
  ['py', 'python'],
] as const;
const knowledgeRank = new Map<string, number>(knowledgeModules.map(([slug], index) => [slug, index]));

export function knowledgeModuleSegment(slug: string): string {
  // A published slug can also be a friendly URL or the daily queue route.
  if (slug === 'queue' || slug.startsWith('~') || knowledgeModules.some(([, path]) => path === slug)) {
    return '~' + slug;
  }
  return knowledgeModules.find(([id]) => id === slug)?.[1] ?? slug;
}

export function knowledgeModuleSlug(segment: string, courses?: readonly { slug: string }[]): string {
  if (segment.startsWith('~')) return segment.slice(1);
  const alias = knowledgeModules.find(([, path]) => path === segment)?.[0];
  if (alias && courses && !courses.some((course) => course.slug === alias)) return segment;
  return alias ?? segment;
}

/** Released modules outside the default list follow in their published order. */
export function byKnowledgeOrder<T>(items: readonly T[], slug: (item: T) => string): T[] {
  const rank = (item: T) => knowledgeRank.get(slug(item)) ?? knowledgeRank.size;
  return [...items].sort((a, b) => rank(a) - rank(b));
}
