import { router } from 'expo-router';
import { Fragment, type ReactNode, useState } from 'react';
import { Divider, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { View } from 'react-native';

import {
  BUILDS_ON,
  cardItems,
  type CardItemView,
  type components,
} from '@climb/core';
import { Panel } from '@/ui/rows';
import { StepMark } from '@/ui/steps';
import { space } from '@/ui/tokens';

type ListedCard = components['schemas']['ListedCard'];

// one card as one row, the same on Overview and Cards: `web-app/pages/cards/cards/`

/** A panel of card rows. `graph` names the cards each row builds on, where it is wider than `cards`. */
export function CardPanel({ cards, graph }: { cards: ListedCard[]; graph?: ListedCard[] }) {
  const [now] = useState(() => Date.now());
  const items = cardItems(cards, now);
  const names = new Map(cardItems(graph ?? cards, now).map((one) => [one.slug, one.name]));
  return (
    <Panel>
      {items.map((item, i) => (
        <Fragment key={item.slug}>
          {i > 0 ? <Divider /> : null}
          <CardItem item={item} names={names} />
        </Fragment>
      ))}
    </Panel>
  );
}

// two lines on two columns, as the web's row: the text, and a right slot that
// a long name wraps beside rather than pushes off the row
function CardItem({ item, names }: { item: CardItemView; names: Map<string, string> }) {
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  const right = [muted, { textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] }];
  const open = () => router.push({ pathname: '/algorithms/cards/[slug]', params: { slug: item.slug } });
  const { started } = item;
  const line = (left: ReactNode, aside: ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[4] }}>
      <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
      {aside}
    </View>
  );
  return (
    <TouchableRipple onPress={open} accessibilityRole="link" accessibilityLabel={item.name}>
      <View style={{ paddingHorizontal: space[4], paddingVertical: space[3], gap: space[1] }}>
        {line(
          <Text variant="titleMedium">{item.name}</Text>,
          started ? (
            <StepMark view={started.steps} named />
          ) : item.problems ? (
            <Text variant="bodySmall" style={right}>
              {item.problems}
            </Text>
          ) : null,
        )}
        {started ? (
          line(
            <Text variant="bodySmall" style={muted}>
              {started.line ?? ''}
            </Text>,
            started.count ? (
              <Text variant="bodySmall" style={right}>
                {started.count}
              </Text>
            ) : null,
          )
        ) : (
          <Text variant="bodySmall" style={muted}>
            {item.summary}
            {item.requires.length > 0 ? (
              <>
                {` · ${BUILDS_ON} `}
                <Text variant="bodySmall" style={{ fontWeight: '500' }}>
                  {item.requires.map((slug) => names.get(slug) ?? slug).join(', ')}
                </Text>
              </>
            ) : null}
          </Text>
        )}
      </View>
    </TouchableRipple>
  );
}
