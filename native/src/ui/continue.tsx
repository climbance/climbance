import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Snackbar, Text, useTheme } from 'react-native-paper';

import {
  continueLabel,
  continueOffered,
  continueCounts,
  continueLine,
  continuePlan,
  emptyContinue,
  EXAM_LINK,
  NEW_STEP,
  queueStart,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { BottomBar, startQueue, Press } from '@/ui/common';

/**
 * The knowledge study's next step, the same on Practice and on Knowledge:
 * the queue Continue would open, its counts, and the press starting it, or
 * the notice saying why nothing is ready with the one act that changes that.
 */
export function useContinue() {
  const st = useStore();
  const { board, newLimit, sessions, now } = st;
  const cont = useMemo(() => continuePlan(board, null, newLimit), [board, newLimit]);
  const counts = useMemo(() => {
    return cont && continueCounts(cont, now, sessions);
  }, [cont, now, sessions]);
  const [empty, setEmpty] = useState(false);
  const notice = empty && counts?.empty ? emptyContinue({ ...counts, newLimit }) : null;

  const open = (limit = newLimit) => {
    const start = queueStart('next', null, { board, newLimit: limit });
    if (start) startQueue(st, 'next', start.queue, start.course);
  };

  const start = () => {
    if (!counts) return;
    if (counts.empty) setEmpty(true);
    else open();
  };

  const act = async () => {
    if (!notice?.action) return;
    setEmpty(false);
    await st.raiseNew();
    open(newLimit + NEW_STEP);
  };

  return {
    counts, start, notice, act,
    clear: () => setEmpty(false),
    ready: continueOffered(counts), acted: st.acted,
  };
}

export type Next = ReturnType<typeof useContinue>;

/**
 * Continue in the bar at the bottom, with its counts above it, as the
 * knowledge home holds it. The home adds Exam beside it, at a lower weight: `web-app/areas.md`.
 */
export function ContinueBar({ next, exam = false }: { next: Next; exam?: boolean }) {
  return (
    <BottomBar bottom={0} row above={<CountsLine next={next} />}>
      {exam ? (
        <Press
          mode="contained-tonal"
          icon="clipboard-check-outline"
          disabled={!next.ready}
          onPress={() => router.push('/exam')}
        >
          {EXAM_LINK}
        </Press>
      ) : null}
      <Press icon="play" style={{ flex: 1 }} disabled={!next.ready} onPress={next.start}>
        {continueLabel(next.acted)}
      </Press>
    </BottomBar>
  );
}

function CountsLine({ next }: { next: Next }) {
  const theme = useTheme();
  return next.counts ? (
    <Text variant="bodySmall" style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant }}>
      {continueLine(next.counts)}
    </Text>
  ) : null;
}

/** Why Continue found nothing ready, above the bar, with its one act. */
export function ContinueNotice({ next }: { next: Next }) {
  return (
    <Snackbar
      visible={!!next.notice}
      onDismiss={next.clear}
      duration={next.notice?.action ? 6000 : 2500}
      action={next.notice?.action ? { label: next.notice.action.label, onPress: () => void next.act() } : undefined}
      wrapperStyle={{ bottom: 160 }}
    >
      {next.notice?.notice}
    </Snackbar>
  );
}
