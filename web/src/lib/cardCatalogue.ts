import { plain } from '@climb/core'
import { Check, Circle, Clock3, Grid2X2, Layers, ListOrdered, ListTree, Network, TextCursorInput, type LucideIcon } from 'lucide-react'

import type { ListedCard } from '@/api/client'

export const catalogueTopics = {
  'searching-ordering': { name: 'Searching & ordering', icon: ListOrdered },
  'data-structures': { name: 'Data structures', icon: Layers },
  'graphs-trees': { name: 'Graphs & trees', icon: Network },
  'dynamic-programming': { name: 'Dynamic programming', icon: Grid2X2 },
  'sequences-strings': { name: 'Sequences & strings', icon: TextCursorInput },
  other: { name: 'Other techniques', icon: ListTree },
} satisfies Record<NonNullable<ListedCard['topic_id']>, { name: string; icon: LucideIcon }>

const inProgress = { label: 'In progress', icon: Circle, tone: 'size-2 fill-primary text-primary' }
export const cardProgressLabels = {
  not_started: null,
  acquiring: inProgress,
  consolidating: inProgress,
  graduated: { label: 'Graduated', icon: Check, tone: 'size-4 text-verdict-passed' },
  lapsed: { label: 'Due for review', icon: Clock3, tone: 'size-4 text-[var(--md-sys-color-tertiary)]' },
}

export function catalogueEntries(cards: ListedCard[]) {
  // Several cards can share a title prefix, such as "DP". Keep those titles in full.
  const prefixes = new Map<string, number>()
  for (const card of cards) {
    const [prefix] = card.title.split(': ')
    prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1)
  }
  return cards.map((card) => {
    const [prefix, ...rest] = card.title.split(': ')
    const subtitle = prefixes.get(prefix) === 1 ? rest.join(': ') : ''
    return {
      ...card,
      name: subtitle ? prefix : card.title,
      summary: card.description ?? (subtitle
        ? subtitle.charAt(0).toUpperCase() + subtitle.slice(1)
        : plain(card.trigger).split(/(?<=[.!?])\s+/, 1)[0]),
      statusLabel: cardProgressLabels[card.status.state]?.label ?? '',
    }
  })
}

export type CatalogueEntry = ReturnType<typeof catalogueEntries>[number]

export function catalogueNames(entries: CatalogueEntry[]) {
  return new Map(entries.map((card) => [card.slug, card.name]))
}
