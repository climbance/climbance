import { CARD_TOPICS, cardItems, type CardTopic } from '@climb/core'
import { Grid2X2, Layers, ListOrdered, ListTree, Network, TextCursorInput, type LucideIcon } from 'lucide-react'

import type { ListedCard } from '@/api/client'

// each topic's icon beside its name from `CARD_TOPICS`, in its order
const icons: Record<CardTopic, LucideIcon> = {
  'searching-ordering': ListOrdered,
  'data-structures': Layers,
  'graphs-trees': Network,
  'dynamic-programming': Grid2X2,
  'sequences-strings': TextCursorInput,
  other: ListTree,
}
export const catalogueTopics = (Object.keys(CARD_TOPICS) as CardTopic[]).map((id) => ({
  id,
  name: CARD_TOPICS[id],
  icon: icons[id],
}))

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
