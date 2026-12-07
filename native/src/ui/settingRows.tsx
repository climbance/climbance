import { Children, Fragment, type ReactNode } from 'react';
import { View } from 'react-native';
import { Divider, Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { Heading, Panel } from '@/ui/rows';
import { space } from '@/ui/tokens';

// the settings' sections, each a card of rows, as the web's page holds them:
// `web-app/pages/settings/`

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Heading sub title={title} />
      <SettingsCard>{children}</SettingsCard>
    </>
  );
}

/** The rows with a thin rule between each two; a row left out leaves no rule. */
export function SettingsCard({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    // faint: the label and the press carry the warning, the border only sets the card apart
    <Panel style={danger ? { borderColor: theme.colors.errorContainer } : undefined}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <Divider /> : null}
          {row}
        </Fragment>
      ))}
    </Panel>
  );
}

/** One row: the label and its muted line, the control beside them or wrapped under. */
export function SettingsRow({
  label,
  sub,
  tone,
  children,
}: {
  label: string;
  sub?: ReactNode;
  tone?: 'destructive';
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: space[4],
        rowGap: space[2],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
      }}
    >
      <View style={{ flexGrow: 1, flexBasis: 160, minWidth: 0, gap: space[0.5] }}>
        <Text variant="titleSmall" style={tone === 'destructive' ? { color: theme.colors.error } : undefined}>
          {label}
        </Text>
        {typeof sub === 'string' ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {sub}
          </Text>
        ) : (
          (sub ?? null)
        )}
      </View>
      {children ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], minWidth: 0 }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** A row that is itself the press: a chevron where it opens more, an icon where it acts at once. */
export function SettingsRowButton({
  label,
  aside,
  icon = 'chevron-right',
  disabled,
  onPress,
}: {
  label: string;
  aside?: string;
  icon?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  return (
    <TouchableRipple onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text variant="titleSmall" style={{ flex: 1 }}>
          {label}
        </Text>
        {aside ? (
          <Text variant="bodySmall" style={{ color: muted }}>
            {aside}
          </Text>
        ) : null}
        <Icon source={icon} size={18} color={muted} />
      </View>
    </TouchableRipple>
  );
}
