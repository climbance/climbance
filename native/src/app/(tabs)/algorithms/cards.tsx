import { Fragment, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Menu, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  continuing,
  depthSections,
  keptCards,
  type components,
  OF,
  CARDS_NONE,
  CARDS_NOTE,
  CONTINUE_STUDYING,
  KEPT_CARDS,
  CARDS_NONE_MATCH,
  CLEAR_THE_FILTER,
  NO_CARD_FILTER,
  SEARCH_CARDS,
  cardFiltered,
  cardsCount,
  matchingCards,
  topicMenuLabel,
  topicOptions,
  type CardTopic,
  type CardsFilter,
} from '@climb/core';
import { useEngine } from '@/lib/useEngine';
import { CardPanel, CardProgress } from '@/ui/cards';
import { Heading } from '@/ui/rows';
import { Loaded, styles } from '@/ui/common';
import { usePullSync } from '@/ui/pull';

type ListedCard = components['schemas']['ListedCard'];

/** The cards by depth in the card graph, searched and filtered by topic as the web's list: `web-app/pages/cards/cards/`. */
export default function CardsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const cards = useEngine('/api/cards');
  const pull = usePullSync(cards.reload);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView refreshControl={pull} contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 24 }]}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {CARDS_NOTE}
        </Text>
        <Loaded of={OF.cards} state={cards} blank={CARDS_NONE}>
          {(data) => <Listing cards={data} />}
        </Loaded>
      </ScrollView>
    </View>
  );
}

// Continue studying as the Overview lists it, the kept cards with nothing
// due, then the rest of the card graph by depth, the roots first, each holding
// the cards the search and the topic leave; the progress counts every card
function Listing({ cards }: { cards: ListedCard[] }) {
  const theme = useTheme();
  const [now] = useState(() => Date.now());
  // in the tab while it is open, as Problems keeps its filters
  const [filter, setFilter] = useState<CardsFilter>(NO_CARD_FILTER);
  const [open, setOpen] = useState(false);
  const shown = matchingCards(cards, filter, now);
  return (
    <>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <TextInput
          mode="outlined"
          dense
          placeholder={SEARCH_CARDS}
          accessibilityLabel={SEARCH_CARDS}
          value={filter.search}
          onChangeText={(search) => setFilter({ ...filter, search })}
          left={<TextInput.Icon icon="magnify" />}
          // shares the row with the menu down to 128, then the menu wraps
          style={{ flexGrow: 1, flexShrink: 1, flexBasis: 128, minWidth: 128, maxWidth: 320 }}
        />
        <Menu
          visible={open}
          onDismiss={() => setOpen(false)}
          anchor={
            <Button
              mode="outlined"
              compact
              icon="chevron-down"
              contentStyle={{ flexDirection: 'row-reverse' }}
              onPress={() => setOpen(true)}
            >
              {topicMenuLabel(filter.topic)}
            </Button>
          }
        >
          {topicOptions(cards, filter, now).map((one) => (
            <Menu.Item
              key={one.value ?? ''}
              title={`${one.label}  ${one.count}`}
              leadingIcon={one.on ? 'check' : undefined}
              onPress={() => {
                setOpen(false);
                setFilter({ ...filter, topic: one.value as CardTopic | null });
              }}
            />
          ))}
        </Menu>
      </View>
      {cardFiltered(filter) ? (
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          <Text variant="titleSmall">{cardsCount(shown.length)}</Text>
          <Button compact onPress={() => setFilter(NO_CARD_FILTER)}>
            {CLEAR_THE_FILTER}
          </Button>
        </View>
      ) : null}
      {shown.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {CARDS_NONE_MATCH}
        </Text>
      ) : (
        <Sections shown={shown} cards={cards} />
      )}
      <CardProgress cards={cards} now={now} />
    </>
  );
}

// `cards` names the cards a row builds on, which the filter may have left out
function Sections({ shown, cards }: { shown: ListedCard[]; cards: ListedCard[] }) {
  const active = continuing(shown);
  const kept = keptCards(shown);
  const rest = shown.filter((card) => !card.continue_studying && card.status.state !== 'graduated');
  return (
    <>
      {active.length > 0 && (
        <>
          <Heading title={CONTINUE_STUDYING} count={active.length} />
          <CardPanel cards={active} graph={cards} />
        </>
      )}
      {kept.length > 0 && (
        <>
          <Heading title={KEPT_CARDS} count={kept.length} />
          <CardPanel cards={kept} graph={cards} />
        </>
      )}
      {depthSections(rest).map((section) => (
        <Fragment key={section.depth}>
          <Heading title={section.title} count={section.cards.length} />
          <CardPanel cards={section.cards} graph={cards} />
        </Fragment>
      ))}
    </>
  );
}
