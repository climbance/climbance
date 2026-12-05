import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View, Pressable } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { knowledgeModuleSlug, foundationsCertifications, CERTS_NONE, CERTS_TITLE, certStates, MODULE_MISSING, OF } from '@climb/core';
import { useStore } from '@/lib/store';
import { CertSheet } from '@/ui/certs';
import { useStudy } from '@/ui/study';
import { fromCopy, Loaded, styles, ScreenHeader } from '@/ui/common';
import { Panel } from '@/ui/rows';
import { usePullSync } from '@/ui/pull';
import { space } from '@/ui/tokens';

export default function CertsScreen() {
  const st = useStore();
  const pull = usePullSync();
  const study = useStudy();
  const theme = useTheme();
  const { module, open } = useLocalSearchParams<{ module: string; open?: string }>();
  const b = st.board(knowledgeModuleSlug(module));
  if (st.catalog?.foundations) return <Redirect href={{ pathname: '/knowledge/[module]', params: { module } }} />;
  const c = b?.courses[0];
  const states = b && c ? certStates(b, c, st.catalog?.certExams ?? []) : null;
  const rows = c && states ? foundationsCertifications(c, states) : [];
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader statusBarHeight={0} title={CERTS_TITLE} note={c ? [c.title] : []} />
      <ScrollView refreshControl={pull} contentContainerStyle={styles.page}>
        <Loaded of={OF.certifications} state={fromCopy(st, b ? rows : null)} blank={c ? CERTS_NONE : MODULE_MISSING}>
          {(rows) => <Panel padded>
            {rows.map((row) => (
              <Pressable key={row.id} accessibilityRole="button" onPress={() => router.setParams({ open: row.id })}
                style={[styles.row, { justifyContent: 'space-between', gap: space[2], minHeight: 48 }]}>
                <Text variant="bodyMedium" style={{ flex: 1 }}>{row.title}</Text>
                <Text variant="bodySmall">{row.progress} · {row.coverage}</Text>
              </Pressable>
            ))}
          </Panel>}
        </Loaded>
      </ScrollView>
      {b && c && states && open && rows.some((row) => row.id === open) ? (
        <CertSheet c={c} b={b} states={states} id={open}
          onClose={() => router.setParams({ open: undefined })} onPractice={study} />
      ) : null}
    </View>
  );
}
