import { CONTINUE_STUDYING, continuing } from '@climb/core'

import { CardItems } from '@/components/CardItem'
import { SectionHeading } from '@/components/SectionHeading'
import { type CatalogueEntry } from '@/lib/cardCatalogue'

// the cards in progress and the kept cards with a review due, as the pick
// would serve them, the same on Overview and Cards: `web-app/pages/practice/board/`
export function ContinueStudying({ entries, names }: { entries: CatalogueEntry[]; names: Map<string, string> }) {
  const listed = continuing(entries)
  if (!listed.length) return null
  return (
    <section className="space-y-stack">
      <SectionHeading title={CONTINUE_STUDYING} count={listed.length} />
      <CardItems items={listed.map((one) => one.item)} names={names} />
    </section>
  )
}
