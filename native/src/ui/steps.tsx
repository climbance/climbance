import { View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { CardStepsView } from '@climb/core';
import { radius, space } from '@/ui/tokens';

// a started card's step, drawn as its screen and its rows draw it:
// `web-app/pages/cards/card/README.md`

const BAR = 4;
const MARK_WIDTH = 48;

function useFill(view: CardStepsView) {
  const theme = useTheme();
  return (mark: CardStepsView['steps'][number]['mark']) =>
    mark === 'ahead'
      ? theme.colors.surfaceVariant
      : mark === 'current' && view.lapsed
        ? theme.colors.tertiary
        : theme.colors.primary;
}

/** The four steps with their names, and the line saying what moves the card on. */
export function StepStrip({ view }: { view: CardStepsView }) {
  const theme = useTheme();
  const fill = useFill(view);
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <View style={{ gap: space[2] }}>
      <View accessible accessibilityLabel={view.spoken} style={{ flexDirection: 'row', gap: space[1] }}>
        {view.steps.map((step) => {
          const current = step.mark === 'current';
          return (
            <View key={step.label} style={{ flex: 1, gap: space[1.5] }}>
              <View style={{ height: BAR, borderRadius: radius(theme).full, backgroundColor: fill(step.mark) }} />
              <Text variant={current ? 'labelLarge' : 'bodySmall'} style={current ? undefined : muted}>
                {step.label}
              </Text>
            </View>
          );
        })}
      </View>
      <Text variant="bodySmall" style={muted}>
        {view.line}
      </Text>
    </View>
  );
}

/** The strip alone, for a row whose note names the step. */
export function StepMark({ view }: { view: CardStepsView }) {
  const theme = useTheme();
  const fill = useFill(view);
  return (
    <View
      accessible
      accessibilityLabel={view.spoken}
      style={{ flexDirection: 'row', gap: space[0.5], width: MARK_WIDTH }}
    >
      {view.steps.map((step) => (
        <View
          key={step.label}
          style={{ flex: 1, height: BAR, borderRadius: radius(theme).full, backgroundColor: fill(step.mark) }}
        />
      ))}
    </View>
  );
}
