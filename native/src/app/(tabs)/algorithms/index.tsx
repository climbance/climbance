import { knowledgeModuleSegment } from '@climb/core';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ALGORITHMS_FOUNDATIONS, BOARD_STUDYING, BROWSE_PROBLEMS,
  OF, OFFERS_HEADING, PICK_ACTION, offerViews, pickView,
  takePick, type PickTarget, type PickView,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useEngine } from '@/lib/useEngine';
import { CardPanel } from '@/ui/cards';
import { Loaded, styles } from '@/ui/common';
import { Heading, PickPanel, PickRow } from '@/ui/rows';
import { usePullSync } from '@/ui/pull';

export default function OverviewScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const st = useStore();
  useEffect(() => {
    if (st.ready && !st.hasToken) router.replace('/login');
  }, [st.ready, st.hasToken]);
  const board = useEngine('/api/board');
  const pull = usePullSync(board.reload);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView refreshControl={pull} contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}>
        <Loaded of={OF.board} state={board}>
          {(data) => (
            <>
              {data.acted && data.pick ? (
                <>
                  <BoardPick pick={data.pick} />
                  <Offers offers={offerViews(data)} />
                </>
              ) : (
                <FirstProblem />
              )}
              {data.in_progress.length > 0 && (
                <>
                  <Heading title={BOARD_STUDYING} count={data.in_progress.length} />
                  <CardPanel technique={null} cards={data.in_progress} />
                </>
              )}
            </>
          )}
        </Loaded>
        {st.catalog?.courses.some((c) => c.slug === 'algo') && (
          <PickPanel>
            <PickRow title={ALGORITHMS_FOUNDATIONS} stats={[]}
              onPress={() => router.push({ pathname: '/knowledge/[module]', params: { module: knowledgeModuleSegment('algo' )} })} />
          </PickPanel>
        )}
      </ScrollView>
    </View>
  );
}

function FirstProblem() {
  const first = useEngine('/api/problems', {}).data?.rows[0];
  return (
    <>
      <Heading title="Practise next" />
      {first && <Text variant="titleMedium">{first.title}</Text>}
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        {first && <Button mode="contained" onPress={() =>
          router.push({ pathname: '/algorithms/problems/[problem]', params: { problem: first.problem_id } })
        }>{PICK_ACTION.problem}</Button>}
        <Button mode={first ? 'outlined' : 'contained'} onPress={() => router.navigate('/algorithms/problems')}>
          {BROWSE_PROBLEMS}
        </Button>
      </View>
    </>
  );
}

function BoardPick({ pick }: { pick: Parameters<typeof pickView>[0] }) {
  const view = pickView(pick);
  const { origin } = useStore().settings;
  const start = () => {
    void getToken().then((token) => takePick(engine(origin, token), pick));
    openPick(view.target);
  };
  return (
    <>
      <Heading title="Practise next" />
      <PickPanel>
        <PickRow title={view.title} note={view.note} stats={[]} aside={
          <Button mode="contained" compact onPress={start}>{PICK_ACTION[view.target.kind]}</Button>
        } />
      </PickPanel>
    </>
  );
}

// the offers under the pick, each opening its act as the pick does: `api/pick.md`
function Offers({ offers }: { offers: PickView[] }) {
  if (offers.length === 0) return null;
  return (
    <>
      <Heading title={OFFERS_HEADING} count={offers.length} />
      <PickPanel>
        {offers.map((view, i) => (
          <PickRow key={i} title={view.title} note={view.note} stats={[]} onPress={() => openPick(view.target)} />
        ))}
      </PickPanel>
    </>
  );
}

// a route per target, as the cards list and the card's screen open the same acts
function openPick(target: PickTarget) {
  if (target.kind === 'recall')
    router.push({ pathname: '/algorithms/cards/[slug]/recall', params: { slug: target.card, template: target.template } });
  else if (target.kind === 'problem')
    router.push({
      pathname: '/algorithms/problems/[problem]',
      params: { problem: target.problem, technique: target.technique, card: target.card },
    });
  else router.push({ pathname: '/algorithms/cards/[slug]', params: { slug: target.card } });
}
