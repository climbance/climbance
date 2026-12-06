import {
  LOGO_SYMBOL_TRANSFORM,
  LOGO_VIEWBOX,
  LOGO_WORD_PATH,
  LOGO_WORD_TRANSFORM,
  SYMBOL_PATHS,
  SYMBOL_VIEWBOX,
} from '@climb/core'

import { cn } from '@/lib/utils'

// the logo: the word in the text colour, the symbol in the brand's.
// Decorative here, since the link around it carries the name
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox={LOGO_VIEWBOX} aria-hidden className={cn('w-auto', className)}>
      <g transform={LOGO_SYMBOL_TRANSFORM} className="text-brand">
        {SYMBOL_PATHS.map((d) => (
          <path key={d} d={d} fill="currentColor" />
        ))}
      </g>
      <path transform={LOGO_WORD_TRANSFORM} d={LOGO_WORD_PATH} fill="currentColor" />
    </svg>
  )
}

// the symbol alone, in the colour around it: 24px and up
export function BrandSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox={SYMBOL_VIEWBOX} aria-hidden className={className}>
      {SYMBOL_PATHS.map((d) => (
        <path key={d} d={d} fill="currentColor" />
      ))}
    </svg>
  )
}
