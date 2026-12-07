import {
  LOGO_SYMBOL_TRANSFORM,
  LOGO_VIEWBOX,
  LOGO_WORD_PATH,
  LOGO_WORD_TRANSFORM,
  SYMBOL_MEDIUM_PATHS,
  SYMBOL_VIEWBOX,
  symbolPaths,
} from '@climb/core';
import Svg, { G, Path } from 'react-native-svg';
import { useTheme } from 'react-native-paper';

import { palette } from './tokens';

// the logo's width to its height, from its viewBox
const LOGO_RATIO = 5853 / 825;

/** The logo, as the web's: the word in the text colour, the symbol in the brand's. */
export function Logo({ height, label }: { height: number; label: string }) {
  const theme = useTheme();
  return (
    <Svg
      viewBox={LOGO_VIEWBOX}
      width={height * LOGO_RATIO}
      height={height}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <G transform={LOGO_SYMBOL_TRANSFORM}>
        {SYMBOL_MEDIUM_PATHS.map((d) => (
          <Path key={d} d={d} fill={palette(theme.dark).brand} />
        ))}
      </G>
      <Path transform={LOGO_WORD_TRANSFORM} d={LOGO_WORD_PATH} fill={theme.colors.onSurface} />
    </Svg>
  );
}

/** The symbol alone in the brand's colour, decorative; its size picks the blades. */
// `dark` draws the dark scheme's brand in either scheme, as the solved panel does
export function BrandSymbol({ size, dark }: { size: number; dark?: boolean }) {
  const theme = useTheme();
  return (
    <Svg viewBox={SYMBOL_VIEWBOX} width={size} height={size} accessible={false}>
      {symbolPaths(size).map((d) => (
        <Path key={d} d={d} fill={palette(dark ?? theme.dark).brand} />
      ))}
    </Svg>
  );
}
