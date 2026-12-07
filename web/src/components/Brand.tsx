import {
  LOGO_SYMBOL_TRANSFORM,
  LOGO_VIEWBOX,
  LOGO_WORD_PATH,
  LOGO_WORD_TRANSFORM,
  SYMBOL_MEDIUM_PATHS,
  SYMBOL_VIEWBOX,
  symbolPaths,
} from '@climb/core'

import { cn } from '@/lib/utils'

// the logo: the word in the text colour, the symbol in the brand's.
// Decorative unless labelled, since a link around it carries the name
export function Logo({ className, label }: { className?: string; label?: string }) {
  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  return (
    <svg viewBox={LOGO_VIEWBOX} {...named} className={cn('w-auto', className)}>
      <g transform={LOGO_SYMBOL_TRANSFORM} className="text-brand">
        {SYMBOL_MEDIUM_PATHS.map((d) => (
          <path key={d} d={d} fill="currentColor" />
        ))}
      </g>
      <path transform={LOGO_WORD_TRANSFORM} d={LOGO_WORD_PATH} fill="currentColor" />
    </svg>
  )
}

// the symbol alone, in the colour around it. `px` is the height the class
// draws it at, which picks the blades: the large ones where it is left out
export function BrandSymbol({
  className,
  px = Infinity,
  viewBox = SYMBOL_VIEWBOX,
  preserve,
}: {
  className?: string
  px?: number
  viewBox?: string
  preserve?: string
}) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio={preserve} aria-hidden className={className}>
      {symbolPaths(px).map((d) => (
        <path key={d} d={d} fill="currentColor" />
      ))}
    </svg>
  )
}
