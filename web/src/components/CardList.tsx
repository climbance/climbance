import { Link } from 'react-router'

import { PickPanel, PickRow } from '@/components/PickRow'
import { StepMark } from '@/components/StepStrip'
import { Button } from '@/components/ui/button'
import { type CatalogueEntry } from '@/lib/cardCatalogue'
import { cardPath } from '@/lib/paths'

export function CardList({ cards, names }: { cards: CatalogueEntry[]; names: Map<string, string> }) {
  return (
    <PickPanel>
      {cards.map((card) => (
        <PickRow
          key={card.slug}
          to={cardPath(card.slug)}
          title={card.name}
          stats={card.steps ? [{ label: '', value: <StepMark view={card.steps} /> }] : []}
          note={<span className="line-clamp-2">{card.summary}</span>}
        >
          {card.requires.length > 0 && (
            // over the row's stretched link, so each name opens its own card
            <div className="relative mt-1 flex flex-wrap items-center gap-x-1 text-meta text-muted-foreground">
              <span>Builds on</span>
              {card.requires.map((slug) => (
                <Button key={slug} asChild variant="ghost" size="sm" className="max-w-full">
                  <Link to={cardPath(slug)}>{names.get(slug) ?? slug}</Link>
                </Button>
              ))}
            </div>
          )}
        </PickRow>
      ))}
    </PickPanel>
  )
}
