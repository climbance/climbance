import { useTheme } from 'react-native-paper';
import Svg, { Circle, Path } from 'react-native-svg';

import { Badge } from '@/ui/rows';

/** A difficulty as the web's tag draws it: a circle filled to the band's share, an empty ring, its left half or the whole disc. */
export function DifficultyBadge({ label }: { label: string }) {
  const color = useTheme().colors.onSurfaceVariant;
  const icon = (
    <Svg width={12} height={12} viewBox="0 0 16 16" accessibilityElementsHidden importantForAccessibility="no">
      <Circle cx={8} cy={8} r={6.25} fill="none" stroke={color} strokeWidth={1.5} />
      {label === 'medium' ? <Path d="M8 1.75 A6.25 6.25 0 0 0 8 14.25 Z" fill={color} /> : null}
      {label === 'hard' ? <Circle cx={8} cy={8} r={6.25} fill={color} /> : null}
    </Svg>
  );
  return <Badge label={label} icon={icon} />;
}
