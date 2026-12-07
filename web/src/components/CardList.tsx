import { CardItems } from '@/components/CardItem'
import { type CatalogueEntry } from '@/lib/cardCatalogue'

export function CardList({ cards, names }: { cards: CatalogueEntry[]; names: Map<string, string> }) {
  return <CardItems items={cards.map((card) => card.item)} names={names} />
}
