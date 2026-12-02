import { ScrollView } from 'react-native';
import { Button } from 'react-native-paper';

import { AI_DRILL_KINDS, kindLabel, startPreview } from '@climb/core';
import { useStore } from '@/lib/store';
import { Blank, startQueue, styles } from '@/ui/common';

export default function AIDrillsScreen() {
  const st = useStore();
  const board = st.board('ai-eng');
  const c = board?.course('ai-eng');
  const kinds = AI_DRILL_KINDS.filter((kind) => c?.kinds.includes(kind));
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {board && kinds.length ? kinds.map((kind) => {
        const preview = startPreview(board, { course: 'ai-eng', kind }, st.newLimit, st.now);
        return (
          <Button key={kind} mode="outlined" disabled={preview.empty}
            onPress={() => startQueue(st, 'drill', preview.queue, 'ai-eng')}>
            {kindLabel(kind)}
          </Button>
        );
      }) : <Blank>No AI Engineering drills available.</Blank>}
    </ScrollView>
  );
}
