import { ALGORITHMS_MENU, BACK_BOARD, type ProblemFrom } from '@climb/core'

export const CARDS_PATH = ALGORITHMS_MENU[2].href
export const cardPath = (slug: string) => `${CARDS_PATH}/${encodeURIComponent(slug)}`

// a short exercise's way back: the card it was opened from with `?card=`, else
// the board, where both exercises are offered
export function exerciseBack(card: string | null, cardTitle: string | undefined) {
  return card
    ? { to: cardPath(card), label: cardTitle ?? card }
    : { to: ALGORITHMS_MENU[0].href, label: BACK_BOARD }
}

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
