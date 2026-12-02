import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import {
  BOARD_NONE, BOARD_PRACTISED, BOARD_UNTOUCHED, OF,
  boardView, techniqueKnowledge, techniqueStats, type components,
} from '@climb/core';
import { useEngine } from '@/lib/useEngine';
import { useStore } from '@/lib/store';
import { Loaded, styles } from '@/ui/common';
import { usePullSync } from '@/ui/pull';
import { Heading, Panel, PickPanel, PickRow } from '@/ui/rows';

const open = (technique: string) => router.push({ pathname: '/algorithms/techniques/[technique]', params: { technique } });

export default function TechniquesScreen() {
  const board = useEngine('/api/board');
  const pull = usePullSync(board.reload);
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView refreshControl={pull} contentContainerStyle={styles.page}>
        <Loaded of={OF.board} state={board} blank={BOARD_NONE} blankWhen={(data) => data.rows.length === 0}>
          {(data) => <TechniqueList board={data} />}
        </Loaded>
      </ScrollView>
    </View>
  );
}

function TechniqueList({ board }: { board: components['schemas']['Board'] }) {
  const theme = useTheme();
  const { board: learner, now } = useStore();
  const all = learner(null);
  const known = (row: (typeof board.rows)[number]) => (all ? techniqueKnowledge(all, row) : null);
  const { untouched, practised, foot } = boardView(board, known);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setClosed((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <>
      {untouched.length > 0 ? (
        <>
          <Heading
            title={BOARD_UNTOUCHED}
            count={untouched.length}
            closed={closed.has('untouched')}
            onToggle={() => toggle('untouched')}
          />
          {closed.has('untouched') ? null : (
            <Panel padded style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 }}>
              {untouched.map((row) => (
                <Text
                  key={row.technique}
                  variant="bodyLarge"
                  accessibilityRole="link"
                  onPress={() => open(row.technique)}
                  style={{ color: theme.colors.primary }}
                >
                  {row.technique}
                </Text>
              ))}
            </Panel>
          )}
        </>
      ) : null}
      {practised.length > 0 ? (
        <>
          <Heading
            title={BOARD_PRACTISED}
            count={practised.length}
            closed={closed.has('practised')}
            onToggle={() => toggle('practised')}
          />
          {closed.has('practised') ? null : (
            <PickPanel>
              {practised.map((row) => (
                <PickRow
                  key={row.technique}
                  title={row.technique}
                  stats={techniqueStats(row, now, known(row))}
                  onPress={() => open(row.technique)}
                />
              ))}
            </PickPanel>
          )}
        </>
      ) : null}
      {foot ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {foot}
        </Text>
      ) : null}
    </>
  );
}
