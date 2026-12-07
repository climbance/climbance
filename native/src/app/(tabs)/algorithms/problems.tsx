import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Button, Switch, Text, TextInput, useTheme } from 'react-native-paper';

import {
  attemptsLabel,
  CLEAR_THE_FILTERS,
  cleared,
  listingQuery,
  listingRow,
  listingView,
  NO_FILTER,
  OF,
  OPEN_RANDOM_PROBLEM,
  PAGE_NEXT,
  PAGE_PREVIOUS,
  pageOf,
  pickQuery,
  PROBLEMS_NONE,
  PROBLEMS_NONE_MATCH,
  PROBLEMS_NOTE,
  problemsCount,
  SEARCH_BY_TITLE,
  searched,
  SHOW_EVERY_TECHNIQUE,
  STATUS_LABELS,
  techniqueLabels,
  toggled,
  type ListingFilter,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { Loaded, styles } from '@/ui/common';
import { DifficultyBadge } from '@/ui/difficulty';
import { PickPanel, PickRow } from '@/ui/rows';
import { Toggle } from '@/ui/toggle';
import { usePullSync } from '@/ui/pull';
import { palette, space } from '@/ui/tokens';

/**
 * Every served problem, filtered, ordered and paged by the engine, as the web's
 * listing: `web-app/pages/problems/listing/`. A row opens the Problem screen,
 * and the filters live in the tab, which the way back returns to.
 */
export default function ProblemsScreen() {
  const theme = useTheme();
  const { origin } = useStore().settings;
  const [filter, setFilter] = useState<ListingFilter>(NO_FILTER);
  const [typed, setTyped] = useState('');
  // a new filter keeps the last page shown until its own arrives
  const listed = useEngine('/api/problems', listingQuery(filter));
  const pull = usePullSync(listed.reload);
  const muted = { color: theme.colors.onSurfaceVariant };

  // the search asks the engine once typing pauses
  useEffect(() => {
    if (typed === filter.search) return;
    const wait = setTimeout(() => setFilter(searched(filter, typed)), 250);
    return () => clearTimeout(wait);
  });

  // the one tag the listing is filtered to is the technique drilled
  function open(problem: string, drilled: string | null) {
    router.push({
      pathname: '/algorithms/problems/[problem]',
      // `from` names the listing, so the sitting's way back names it
      params: drilled ? { problem, technique: drilled, from: 'problems' } : { problem, from: 'problems' },
    });
  }

  async function openRandom(drilled: string | null) {
    const { data } = await engine(origin, await getToken()).GET('/api/random-problem', {
      params: { query: pickQuery(filter) },
    });
    if (data?.problem_id) open(data.problem_id, drilled);
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView refreshControl={pull} contentContainerStyle={[styles.page, { paddingBottom: space[6] }]}>
        <Text variant="bodyMedium" style={muted}>
          {PROBLEMS_NOTE}
        </Text>
        <Loaded
          of={OF.problems}
          state={listed}
          blank={PROBLEMS_NONE}
          blankWhen={(one) => one.shown === 0 && !listingView(one, filter).filtered}
        >
          {(data) => {
            const view = listingView(data, filter);
            const labels = techniqueLabels(view);
            return (
              <>
                <TextInput
                  mode="outlined"
                  dense
                  placeholder={SEARCH_BY_TITLE}
                  accessibilityLabel={SEARCH_BY_TITLE}
                  value={typed}
                  onChangeText={setTyped}
                  left={<TextInput.Icon icon="magnify" />}
                />
                {(
                  [
                    ['difficulties', view.difficulties],
                    ['techniques', view.tags],
                    ['statuses', view.statuses],
                  ] as const
                ).map(([kind, chips]) => (
                  <View key={kind} style={[styles.row, { flexWrap: 'wrap' }]}>
                    {chips.map((chip) => (
                      <Toggle key={chip.name} on={chip.on} onPress={() => setFilter(toggled(filter, kind, chip.name))}>
                        {`${kind === 'statuses' ? STATUS_LABELS[chip.name] : chip.label} ${chip.count}`}
                      </Toggle>
                    ))}
                  </View>
                ))}
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={SHOW_EVERY_TECHNIQUE}
                  accessibilityState={{ checked: filter.every }}
                  onPress={() => setFilter({ ...filter, every: !filter.every })}
                  style={[styles.row, { minHeight: 48, justifyContent: 'space-between' }]}
                >
                  <Text variant="bodyMedium">{SHOW_EVERY_TECHNIQUE}</Text>
                  <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <Switch value={filter.every} />
                  </View>
                </Pressable>
                <View style={[styles.row, { flexWrap: 'wrap' }]}>
                  <Text variant="titleSmall">{problemsCount(view.shown)}</Text>
                  {view.filtered ? (
                    <Button
                      compact
                      onPress={() => {
                        setTyped('');
                        setFilter(cleared(filter));
                      }}
                    >
                      {CLEAR_THE_FILTERS}
                    </Button>
                  ) : null}
                  {view.pickable > 0 ? (
                    <Button mode="outlined" compact style={{ marginLeft: 'auto' }} onPress={() => void openRandom(view.drilled)}>
                      {OPEN_RANDOM_PROBLEM}
                    </Button>
                  ) : null}
                </View>
                {view.shown === 0 ? (
                  <Text variant="bodyMedium" style={muted}>
                    {PROBLEMS_NONE_MATCH}
                  </Text>
                ) : (
                  <PickPanel>
                    {view.rows.map((one) => {
                      const row = listingRow(one, filter.every, labels);
                      return (
                        <PickRow
                          key={row.id}
                          title={row.title}
                          stats={
                            row.record?.kind === 'attempted'
                              ? [{ label: attemptsLabel(row.record.attempts), value: row.record.attempts }]
                              : []
                          }
                          note={row.note ?? undefined}
                          aside={
                            <View style={[styles.row, { gap: space[2] }]}>
                              {row.record?.kind === 'solved' ? (
                                <MaterialCommunityIcons
                                  name="check"
                                  size={18}
                                  accessibilityLabel="solved"
                                  color={palette(theme.dark).passed}
                                />
                              ) : null}
                              {/* a fixed slot, so the difficulties read down one column */}
                              <View style={{ width: 76, marginRight: space[3] }}>
                                {row.difficulty ? <DifficultyBadge label={row.difficulty} /> : null}
                              </View>
                            </View>
                          }
                          onPress={() => open(row.id, view.drilled)}
                        />
                      );
                    })}
                  </PickPanel>
                )}
                {view.pages > 1 ? (
                  <View style={[styles.row, { justifyContent: 'center' }]}>
                    <Button
                      mode="outlined"
                      compact
                      disabled={view.page === 1}
                      onPress={() => setFilter({ ...filter, page: view.page - 1 })}
                    >
                      {PAGE_PREVIOUS}
                    </Button>
                    <Text variant="bodySmall" style={muted}>
                      {pageOf(view.page, view.pages)}
                    </Text>
                    <Button
                      mode="outlined"
                      compact
                      disabled={view.page === view.pages}
                      onPress={() => setFilter({ ...filter, page: view.page + 1 })}
                    >
                      {PAGE_NEXT}
                    </Button>
                  </View>
                ) : null}
              </>
            );
          }}
        </Loaded>
      </ScrollView>
    </View>
  );
}
