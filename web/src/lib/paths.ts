import { ALGORITHMS_MENU, type ProblemFrom } from '@climb/core'

export const CARDS_PATH = ALGORITHMS_MENU[2].href
export const cardPath = (slug: string) => `${CARDS_PATH}/${encodeURIComponent(slug)}`

// the page a problem was opened from, as the web addresses it
export function fromPath(from: ProblemFrom): string {
  switch (from.kind) {
    case 'card':
      return cardPath(from.slug)
    case 'listing':
      return from.query ? `/algorithms/problems?${from.query}` : '/algorithms/problems'
    case 'technique':
      return `/algorithms/techniques/${encodeURIComponent(from.technique)}`
    case 'board':
      return ALGORITHMS_MENU[0].href
  }
}
