
const knowledgeModules = [
  ['ai-eng', 'ai-engineering'],
  ['sys-design', 'system-design'],
  ['algo', 'algorithms'],
  ['py', 'python'],
] as const;
const knowledgeRank = new Map<string, number>(knowledgeModules.map(([slug], index) => [slug, index]));

export function knowledgeModuleSegment(slug: string): string {
  return knowledgeModules.find(([id]) => id === slug)?.[1] ?? slug;
}

export function knowledgeModuleSlug(segment: string): string {
  return knowledgeModules.find(([, path]) => path === segment)?.[0] ?? segment;
}

/** Released modules outside the default list follow in their published order. */
export function byKnowledgeOrder<T>(items: readonly T[], slug: (item: T) => string): T[] {
  const rank = (item: T) => knowledgeRank.get(slug(item)) ?? knowledgeRank.size;
  return [...items].sort((a, b) => rank(a) - rank(b));
}
