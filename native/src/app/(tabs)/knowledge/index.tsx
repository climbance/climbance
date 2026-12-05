import { useMemo } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useTheme } from 'react-native-paper';

import {
  MODULES_HEADING,
  MODULES_OF,
  NO_MODULES,
  SYNC_NOW,
  FOUNDATIONS,
  knowledgeHome,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { fromCopy, Loaded, styles, SyncBanner, SyncLine, ScreenHeader } from '@/ui/common';
import { ContinueAction, ContinueNotice, useContinue } from '@/ui/continue';
import { AccountMenu } from '@/ui/account';
import { ModuleRow } from '@/ui/modules';
import { Heading, PanelItem } from '@/ui/rows';
import { usePullSync } from '@/ui/pull';
import { space } from '@/ui/tokens';

export default function Home() {
  const st = useStore();
  const pull = usePullSync();
  const theme = useTheme();
  const next = useContinue();

  const { board } = st;
  const b = useMemo(() => board(null), [board]);
  const { now } = st;
  const rows = useMemo(() => b ? knowledgeHome(b, now) : [], [b, now]);
  // a snapshot holding no module reads as empty, as on the web; the banner
  // above names a failed sync
  const body =
    !st.catalog || rows.length === 0 ? (
      <Loaded of={MODULES_OF} state={fromCopy(st, st.ready ? [] : null)} blank={NO_MODULES}>
        {() => null}
      </Loaded>
    ) : null;
  const header = (
    <View style={{ gap: space[3], marginBottom: space[3] }}>
      <SyncBanner sync={st.sync} />
      <ContinueAction next={next} />
      {body}
      {rows.length ? <Heading title={MODULES_HEADING} count={rows.length} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader statusBarHeight={0} title={FOUNDATIONS} back={null} aside={<AccountMenu />} />
      <FlatList
        refreshControl={pull}
        data={rows}
        keyExtractor={(r) => r.c.slug}
        ListHeaderComponent={header}
        ListFooterComponent={
          <Pressable onPress={() => st.requestSync(0)} accessibilityLabel={SYNC_NOW} style={{ marginTop: space[3] }}>
            <SyncLine sync={st.sync} showError={false} />
          </Pressable>
        }
        contentContainerStyle={{ padding: space[4], paddingBottom: space[6] }}
        renderItem={({ item, index }) => (
          <PanelItem first={index === 0} last={index === rows.length - 1}>
            <ModuleRow row={item} />
          </PanelItem>
        )}
      />
      <ContinueNotice next={next} />
    </View>
  );
}
