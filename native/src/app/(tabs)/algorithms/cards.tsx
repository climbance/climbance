import { Fragment } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { depthSections, keptCards, type components, OF, CARDS_NONE, CARDS_NOTE, KEPT_CARDS } from '@climb/core';
import { useEngine } from '@/lib/useEngine';
import { CardPanel } from '@/ui/cards';
import { Heading } from '@/ui/rows';
import { Loaded, styles } from '@/ui/common';
import { usePullSync } from '@/ui/pull';

type ListedCard = components['schemas']['ListedCard'];

/** The cards by depth in the card graph, as the web's list reads them: `web-app/pages/cards/cards/`. */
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

// the kept cards, then the rest of the card graph by depth, the roots first;
// each row names the cards it requires where the web draws edges
function Listing({ cards }: { cards: ListedCard[] }) {
  const kept = keptCards(cards);
  return (
    <>
      {kept.length > 0 && (
        <>
          <Heading title={KEPT_CARDS} count={kept.length} />
          <CardPanel cards={kept} graph={cards} />
        </>
      )}
      {depthSections(cards.filter((card) => card.status.state !== 'graduated')).map((section) => (
        <Fragment key={section.depth}>
          <Heading title={section.title} count={section.cards.length} />
          <CardPanel cards={section.cards} graph={cards} />
        </Fragment>
      ))}
    </>
  );
}
