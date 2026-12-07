import type { ComponentProps } from 'react';
import { ActivityIndicator, Animated, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

type Props = ComponentProps<typeof Button> & { busy: boolean };

// a press whose act is running keeps its label and width: `web-app/design-system.md`.
// With an icon the spinner takes the icon's place, and without one it covers the label
export function BusyButton({ busy, disabled, icon, style, labelStyle, children, ...props }: Props) {
  const theme = useTheme();
  if (icon)
    return (
      <Button {...props} icon={icon} style={style} labelStyle={labelStyle} loading={busy} disabled={disabled || busy}>
        {children}
      </Button>
    );
  return (
    // the press's place, so a margin set on it moves the spinner too
    <Animated.View style={style}>
      <Button {...props} disabled={disabled || busy} labelStyle={[labelStyle, busy && styles.hidden]}>
        {children}
      </Button>
      {busy ? (
        <View pointerEvents="none" style={styles.over}>
          <ActivityIndicator size={18} color={theme.colors.onSurfaceDisabled} />
        </View>
      ) : null}
    </Animated.View>
  );
}

// the line beside busy presses saying what runs, read out as it changes
export function BusyNote({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Text
      variant="bodySmall"
      accessibilityLiveRegion="polite"
      style={{ color: theme.colors.onSurfaceVariant, flexShrink: 1 }}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
