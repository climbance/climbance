import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  certById,
  foundationsCertifications,
  CERTS_NONE,
  CERTS_TITLE,
  certStates,
  modulesInOrder,
  type CertStatus,
  type Course,
  OF,
} from '@climb/core';
import { useStore } from '@/lib/store';

import { Panel } from '@/ui/rows';
import { CertSheet } from '@/ui/certs';
import { useStartSheet } from '@/ui/start';
import { fromCopy, Loaded, styles, ScreenHeader } from '@/ui/common';
import { PageSection, type Sections, SectionBar, useSections } from '@/ui/sections';
import { usePullSync } from '@/ui/pull';
import { space } from '@/ui/tokens';

export default function CertsScreen() {
  const st = useStore();
  const pull = usePullSync();
  const starter = useStartSheet();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { open } = useLocalSearchParams<{ open?: string }>();
  const [picked, setPicked] = useState<{ course: string; id: string } | null>(() => {
    const found = certById(st.catalog, open);
    return found && open ? { course: found.c.slug, id: open } : null;
  });
  const { board } = st;
  const modules = useMemo(
    () =>
      modulesInOrder(st.catalog?.courses ?? [], st.courseOrder, board, (c) => !!c.certs).map(({ c, b }) => ({
        c,
        b,
        states: certStates(b, c, st.catalog?.certExams ?? []),
      })),
    [st.catalog, st.courseOrder, board],
  );
  const shown = modules.find((m) => m.c.slug === picked?.course);
  const sections = useSections(modules.map(({ c }) => ({ id: c.slug, label: c.title })));

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={CERTS_TITLE} />
      {!modules.length ? (
        <View style={styles.page}>
          <Loaded of={OF.certifications} state={fromCopy(st, st.catalog ? modules : null)} blank={CERTS_NONE}>
            {() => null}
          </Loaded>
        </View>
      ) : (
        <>
          <SectionBar sections={sections} />
          <ScrollView
            refreshControl={pull}
            ref={sections.scroll}
            onScroll={sections.onScroll}
            onScrollBeginDrag={sections.onScrollBeginDrag}
            scrollEventThrottle={32}
            contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 24 }]}
          >
            {modules.map(({ c, states }) => (
              <CertificationList
                key={c.slug}
                of={sections}
                c={c}
                states={states}
                onPick={(id) => setPicked({ course: c.slug, id })}
              />
            ))}
          </ScrollView>
        </>
      )}
      {picked && shown ? (
        <CertSheet
          c={shown.c}
          b={shown.b}
          id={picked.id}
          states={shown.states}
          onClose={() => setPicked(null)}
          onPractice={starter.open}
        />
      ) : null}
      {starter.sheet}
    </View>
  );
}

function CertificationList(props: { of: Sections; c: Course; states: Map<string, CertStatus>; onPick: (id: string) => void }) {
  const { c, states, onPick } = props;
  const theme = useTheme();
  const rows = foundationsCertifications(c, states);
  return (
    <PageSection of={props.of} id={c.slug} title={c.title} count={rows.length}>
      <Panel padded>
        {rows.map((row) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            onPress={() => onPick(row.id)}
            style={[styles.row, { justifyContent: 'space-between', gap: space[2], minHeight: 48 }]}
          >
            <Text variant="bodyMedium" style={{ flex: 1 }}>{row.title}</Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {row.progress} · {row.coverage}
            </Text>
          </Pressable>
        ))}
      </Panel>
    </PageSection>
  );
}
