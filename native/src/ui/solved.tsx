import { useMaterial3Theme } from '@pchmn/expo-material3-theme';
import type { SolvedAct, SolvedView } from '@climb/core';
import { useMemo } from 'react';
import { View } from 'react-native';
import { Button, MD3DarkTheme, Text } from 'react-native-paper';

import { BrandSymbol } from './brand';
import { palette, radius, space } from './tokens';

// a solve's moment under the code, in the dark scheme's colours in either
// scheme, as on the web: `web-app/brand.md`
export function SolvedPanel({
  view,
  next,
  other,
  onAct,
}: {
  view: SolvedView;
  next: SolvedAct;
  other: SolvedAct | null;
  onAct: (act: SolvedAct['act']) => void;
}) {
  const { theme: m3 } = useMaterial3Theme();
  const dark = useMemo(() => ({ ...MD3DarkTheme, colors: m3.dark }), [m3]);
  const tones = palette(true);
  return (
    <View
      style={{
        overflow: 'hidden',
        borderRadius: radius(dark).lg,
        backgroundColor: tones.brandWash,
        padding: space[4],
        gap: space[2],
      }}
    >
      <View style={{ position: 'absolute', right: space[4], bottom: -space[5] }}>
        <BrandSymbol size={120} dark />
      </View>
      <Text variant="titleLarge" accessibilityRole="header" style={{ color: tones.brandDeep, fontWeight: '600', paddingRight: 96 }}>
        {view.heading}
      </Text>
      {/* cut to one line on screen; a screen reader reads the whole name */}
      <Text variant="bodyMedium" numberOfLines={1} accessibilityLabel={view.name}
        style={{ color: tones.brandDeep, paddingRight: 96 }}>
        {view.name}
      </Text>
      <Text variant="bodyMedium" style={{ color: tones.passed, fontWeight: '500' }}>
        {view.count}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingTop: space[1] }}>
        <Button mode="contained" theme={dark} icon="arrow-right" contentStyle={{ flexDirection: 'row-reverse' }}
          onPress={() => onAct(next.act)}>
          {next.label}
        </Button>
        {other ? (
          <Button mode="text" theme={dark} onPress={() => onAct(other.act)}>
            {other.label}
          </Button>
        ) : null}
      </View>
    </View>
  );
}
