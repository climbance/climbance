import { knowledgeModuleSegment } from '@climb/core';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BROWSE_PROBLEMS,
  CARD_COUNTS,
  CARDS_KEPT,
  CONTINUE_STUDYING,
  FOUNDATIONS,
  FOUR_STAGES,
  HOW_IT_WORKS,
  OF,
  OPEN_THE_CARD,
  OVERVIEW_FIRST_NOTE,
  PICK_ACTION,
  QUESTIONS_PASSED,
  START_HERE,
  SUGGESTED_FOR_YOU,
  YOUR_CARD_PROGRESS,
  allCards,
  cardCounts,
  cardItems,
  continuing,
  heroNote,
  firstCard,
  firstVisit,
  fundamentalsRow,
  moduleRows,
  overviewSuggestions,
  pickView,
  stageRows,
  takePick,
  type components,
  type PickTarget,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useEngine } from '@/lib/useEngine';
import { CardPanel } from '@/ui/cards';
import { Loaded, styles } from '@/ui/common';
import { Heading, Panel, PickPanel, PickRow, Progress, Stat } from '@/ui/rows';
import { StepMark } from '@/ui/steps';
import { usePullSync } from '@/ui/pull';
import { space } from '@/ui/tokens';

type ListedCard = components['schemas']['ListedCard'];

// Algorithms Overview, in the web's order with its right column last:
// `web-app/pages/practice/board/`
export default function OverviewScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const st = useStore();
  useEffect(() => {
    if (st.ready && !st.hasToken) router.replace('/login');
  }, [st.ready, st.hasToken]);
  const board = useEngine('/api/board');
  const pull = usePullSync(board.reload);
  const [shown] = useState(() => Date.now());
  const { board: learnerBoard, now } = st;
  const algorithms = useMemo(() => {
    const all = learnerBoard(null);
    const row = all && moduleRows(all, now).find((one) => one.c.slug === 'algo');
    return all && row ? { row, view: fundamentalsRow(all, row) } : null;
  }, [learnerBoard, now]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView refreshControl={pull} contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}>
        <Loaded of={OF.board} state={board}>
          {(data) => {
            const cards = data.cards ?? [];
            const first = firstVisit(cards);
            const starting = first ? firstCard(cards) : null;
            const active = continuing(cards);
            const shelf = overviewSuggestions(cards, starting ? starting.slug : (data.pick?.card_slug ?? null));
            return (
              <>
                {first ? (
                  <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                    {OVERVIEW_FIRST_NOTE}
                  </Text>
                ) : null}
                {starting ? (
                  <StartHere card={starting} now={shown} />
                ) : data.pick ? (
                  <BoardPick pick={data.pick} name={cardItems(cards, shown).find((one) => one.slug === data.pick?.card_slug)?.name} />
                ) : (
                  <FirstProblem />
                )}
                {active.length > 0 ? (
                  <>
                    <Heading title={CONTINUE_STUDYING} count={active.length} />
                    <CardPanel cards={active} graph={cards} />
                  </>
                ) : null}
                {shelf.length > 0 ? (
                  <>
                    <Heading
                      title={SUGGESTED_FOR_YOU}
                      aside={
                        // a text link, unpadded, so it ends at the list's right edge
                        <Pressable
                          accessibilityRole="link"
                          hitSlop={12}
                          onPress={() => router.navigate('/algorithms/cards')}
                        >
                          <Text variant="labelLarge" numberOfLines={1} style={{ color: theme.colors.primary }}>
                            {allCards(cards.length)}
                          </Text>
                        </Pressable>
                      }
                    />
                    <CardPanel cards={shelf} graph={cards} />
                  </>
                ) : null}
                {algorithms ? (
                  <>
                    <Heading title={FOUNDATIONS} />
                    <PickPanel>
                      <PickRow
                        title={algorithms.view.title}
                        note={algorithms.view.note}
                        stats={algorithms.view.stats}
                        progress={algorithms.view.progress && { ...algorithms.view.progress, label: QUESTIONS_PASSED }}
                        onPress={() =>
                          router.push({
                            pathname: '/knowledge/[module]',
                            params: { module: knowledgeModuleSegment('algo') },
                          })
                        }
                      />
                    </PickPanel>
                  </>
                ) : null}
                {first ? <HowItWorks /> : <CardProgress cards={cards} now={shown} />}
              </>
            );
          }}
        </Loaded>
      </ScrollView>
    </View>
  );
}

// the card a first visit starts on, opened and never started from here
function StartHere({ card, now }: { card: ListedCard; now: number }) {
  const studied = useEngine('/api/cards/{slug}', { slug: card.slug });
  const [item] = cardItems([card], now);
  const open = () => router.push({ pathname: '/algorithms/cards/[slug]', params: { slug: card.slug } });
  return (
    <>
      <Heading title={START_HERE} />
      <PickPanel>
        <PickRow
          title={card.title}
          note={heroNote(item.summary, studied.data?.rungs ?? null).join('\n')}
          stats={[]}
          aside={
            <Button mode="contained" compact onPress={open}>
              {OPEN_THE_CARD}
            </Button>
          }
        />
      </PickPanel>
    </>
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

function BoardPick({ pick, name }: { pick: Parameters<typeof pickView>[0]; name?: string }) {
  const view = pickView(pick, name);
  const { origin } = useStore().settings;
  const start = () => {
    void getToken().then((token) => takePick(engine(origin, token), pick));
    openPick(view.target);
  };
  return (
    <>
      <Heading title={view.heading} />
      <PickPanel>
        <PickRow title={view.title} note={view.note} stats={[]} aside={
          <Button mode="contained" compact onPress={start}>{PICK_ACTION[view.target.kind]}</Button>
        } />
      </PickPanel>
    </>
  );
}

function HowItWorks() {
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <Panel padded>
      <Text variant="titleMedium">{HOW_IT_WORKS}</Text>
      <Text variant="bodySmall" style={muted}>
        {FOUR_STAGES}
      </Text>
      {stageRows().map((row) => (
        <View key={row.steps.current} style={{ gap: space[1] }}>
          <StepMark view={row.steps} named />
          <Text variant="bodySmall" style={muted}>
            {row.line}
          </Text>
        </View>
      ))}
    </Panel>
  );
}

function CardProgress({ cards, now }: { cards: ListedCard[]; now: number }) {
  const theme = useTheme();
  const counts = cardCounts(cards, now);
  const rows: [string, number][] = [
    [CARD_COUNTS.learning, counts.learning],
    [CARD_COUNTS.waiting, counts.waiting],
    [CARD_COUNTS.checking, counts.checking],
    [CARD_COUNTS.notStarted, counts.notStarted],
  ];
  return (
    <Panel padded>
      <Text variant="titleMedium">{YOUR_CARD_PROGRESS}</Text>
      <Stat value={`${counts.kept} / ${counts.total}`} label={CARDS_KEPT} />
      {counts.total > 0 ? <Progress value={counts.kept} total={counts.total} label={CARDS_KEPT} /> : null}
      {rows.map(([label, n]) => (
        <View key={label} style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {label}
          </Text>
          <Text variant="labelLarge">{n}</Text>
        </View>
      ))}
    </Panel>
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
