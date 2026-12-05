import { Link } from 'react-router'

import { cardProgressLabels, type CatalogueEntry } from '@/lib/cardCatalogue'
import { cardPath } from '@/lib/paths'

export function CardList({ cards, names }: { cards: CatalogueEntry[]; names: Map<string, string> }) {
  return (
    <ul className="divide-y divide-border rounded-lg bg-card">
      {cards.map((card) => {
        const status = cardProgressLabels[card.status.state]
        return (
          <li key={card.slug} data-card={card.slug} className="min-w-0 first:rounded-t-lg last:rounded-b-lg">
            <Link
              to={cardPath(card.slug)}
              aria-labelledby={`catalogue-title-${card.slug}`}
              className="group grid gap-x-5 gap-y-1 rounded-t-[inherit] px-4 pt-3 pb-1 last:rounded-b-[inherit] last:pb-3 hover:bg-accent sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <span id={`catalogue-title-${card.slug}`} className="font-semibold group-hover:underline">{card.name}</span>
              {status && (
                <span className="inline-flex items-center gap-1.5 text-meta text-muted-foreground sm:col-start-2 sm:row-start-1">
                  <status.icon aria-hidden className={status.tone} />
                  {status.label}
                </span>
              )}
              <span className="line-clamp-2 min-w-0 text-meta text-muted-foreground sm:col-span-2">{card.summary}</span>
            </Link>
            {card.requires.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-1 px-4 pb-2 text-meta text-muted-foreground">
                <span>Builds on</span>
                {card.requires.map((slug) => (
                  <Link key={slug} to={cardPath(slug)}
                    className="inline-flex min-h-11 max-w-full items-center rounded-md px-2 py-1 text-primary underline underline-offset-2 hover:bg-accent">
                    {names.get(slug) ?? slug}
                  </Link>
                ))}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
