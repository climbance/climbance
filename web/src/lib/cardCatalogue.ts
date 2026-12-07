import { cardItems } from '@climb/core'
import { Grid2X2, Layers, ListOrdered, ListTree, Network, TextCursorInput, type LucideIcon } from 'lucide-react'

import type { ListedCard } from '@/api/client'

export const catalogueTopics = {
  'searching-ordering': { name: 'Searching & ordering', icon: ListOrdered },
  'data-structures': { name: 'Data structures', icon: Layers },
  'graphs-trees': { name: 'Graphs & trees', icon: Network },
  'dynamic-programming': { name: 'Dynamic programming', icon: Grid2X2 },
  'sequences-strings': { name: 'Sequences & strings', icon: TextCursorInput },
  other: { name: 'Other techniques', icon: ListTree },
} satisfies Record<NonNullable<ListedCard['topic_id']>, { name: string; icon: LucideIcon }>

// each card with its row, read once over the whole list so a name is unique
export function catalogueEntries(cards: ListedCard[], now: number) {
  const items = cardItems(cards, now)
  return cards.map((card, i) => ({
    ...card,
    item: items[i],
    name: items[i].name,
    statusLabel: items[i].started?.steps.current ?? '',
  }))
}

export type CatalogueEntry = ReturnType<typeof catalogueEntries>[number]

export function catalogueNames(entries: CatalogueEntry[]) {
  return new Map(entries.map((card) => [card.slug, card.name]))
}
