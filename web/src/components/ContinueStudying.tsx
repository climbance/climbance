import { CONTINUE_STUDYING, continuing } from '@climb/core'

import { CardItems } from '@/components/CardItem'
import { SectionHeading } from '@/components/SectionHeading'
import { type CatalogueEntry } from '@/lib/cardCatalogue'

// the cards in progress and the kept cards with a review due, as the pick
// would serve them: `web-app/pages/practice/board/`. Cards lists its kept
// cards in Kept instead, so passes `kept={false}`
export function ContinueStudying({
  entries,
  names,
  kept = true,
}: {
  entries: CatalogueEntry[]
  names: Map<string, string>
  kept?: boolean
}) {
  const listed = continuing(entries).filter((one) => kept || one.status.state !== 'graduated')
  if (!listed.length) return null
  return (
    <section className="space-y-stack">
      <SectionHeading title={CONTINUE_STUDYING} count={listed.length} />
      <CardItems items={listed.map((one) => one.item)} names={names} />
    </section>
  )
}
