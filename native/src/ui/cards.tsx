import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Divider, Text, useTheme } from 'react-native-paper';

import { View } from 'react-native';

import {
  BUILDS_ON,
  cardItems,
  type CardItemView,
  type components,
  RUNGS_SOLVED,
} from '@climb/core';
import { Panel, PickRow, Progress, ROW_BAR_WIDTH } from '@/ui/rows';
import { StepMark } from '@/ui/steps';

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

function CardItem({ item, names }: { item: CardItemView; names: Map<string, string> }) {
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  const open = () => router.push({ pathname: '/algorithms/cards/[slug]', params: { slug: item.slug } });
  const { started } = item;
  if (started)
    return (
      <PickRow title={item.name} stats={started.last ? [{ label: '', value: started.last }] : []} onPress={open}>
        <StepMark view={started.steps} named />
        {started.line ? (
          <Text variant="bodySmall" style={muted}>
            {started.line}
          </Text>
        ) : null}
        {started.progress ? (
          <View style={{ maxWidth: ROW_BAR_WIDTH }}>
            <Progress value={started.progress.solved} total={started.progress.rungs} label={RUNGS_SOLVED} />
          </View>
        ) : null}
        {started.ability ? (
          <Text variant="bodySmall" style={muted}>
            {started.ability}
          </Text>
        ) : null}
      </PickRow>
    );
  return (
    <PickRow title={item.name} stats={[]} onPress={open}>
      <Text variant="bodySmall" numberOfLines={2} style={muted}>
        {item.summary}
      </Text>
      {item.requires.length > 0 ? (
        <Text variant="bodySmall" style={muted}>
          {`${BUILDS_ON} ${item.requires.map((slug) => names.get(slug) ?? slug).join(', ')}`}
        </Text>
      ) : null}
    </PickRow>
  );
}
