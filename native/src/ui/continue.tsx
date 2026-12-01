import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Snackbar, Text, TouchableRipple, useTheme } from 'react-native-paper';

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
  reviewAllLabel,
  delayedPlan,
  DELAYED_OUTSIDE,
  continueAct,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { BottomBar, startExam, startQueue, styles, Press } from '@/ui/common';
import { radius, space } from '@/ui/tokens';

/**
 * The knowledge study's next step, the same on Practice and on Knowledge:
 * the queue Continue would open, its counts, and the press starting it, or
 * the notice saying why nothing is ready with the one act that changes that.
 */
export function useContinue() {
  const st = useStore();
  const { board, focus, newLimit, sessions, now } = st;
  const cont = useMemo(() => continuePlan(board, focus, null, newLimit), [board, focus, newLimit]);
  const counts = useMemo(() => {
    const all = board(null);
    return cont && all ? continueCounts(cont, all, now, sessions) : null;
  }, [board, cont, now, sessions]);
  const [empty, setEmpty] = useState(false);
  const notice = empty && counts?.empty ? emptyContinue({ ...counts, newLimit, focus }) : null;

  const open = (mode: 'next' | 'review', limit = newLimit) => {
    const start = queueStart(mode, null, { board, focus, newLimit: limit });
    if (start) startQueue(st, mode, start.queue, start.course, start.include);
  };

  const start = () => {
    if (!counts) return;
    if (counts.empty) setEmpty(true);
    else open('next');
  };

  const act = async () => {
    if (!notice?.action) return;
    setEmpty(false);
    const step = continueAct(notice.action.kind);
    if (step.raise) await st.raiseNew();
    if (step.clearFocus) void st.setFocus(null);
    if (step.open === 'queue') open('next', newLimit + NEW_STEP);
    else if (step.open === 'review') open('review');
    else if (step.open === 'certs') router.push('/certs');
  };

  return {
    cont, counts, focus, start, notice, act,
    reviewAll: () => open('review'),
    takeDelayedOutside: () => {
      if (counts?.delayedOutside) startExam(st, delayedPlan(counts.delayedOutside));
    },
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

/** What Continue serves, with separate actions for work outside a strict focus. */
// `bare` drops the counts the focus card already reads
function CountsLine({ next, bare = false, start = false }: { next: Next; bare?: boolean; start?: boolean }) {
  const theme = useTheme();
  const { counts, focus } = next;
  const reviewAll = next.notice?.action?.kind === 'review' ? 0 : (counts?.reviewAll ?? 0);
  if (!counts || (bare && reviewAll === 0 && !counts.delayedOutside)) return null;
  return (
    <View style={[styles.row, { justifyContent: start ? 'flex-start' : 'center', flexWrap: 'wrap', minHeight: 24 }]}>
      {bare ? null : (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {continueLine(counts, !!focus?.strict)}
        </Text>
      )}
      {reviewAll > 0 ? (
        <TouchableRipple
          onPress={next.reviewAll}
          borderless
          accessibilityRole="link"
          accessibilityLabel={reviewAllLabel(reviewAll)}
          style={{
            minHeight: 48,
            justifyContent: 'center',
            paddingHorizontal: space[1],
            borderRadius: radius(theme).lg,
          }}
        >
          <Text variant="bodySmall" style={{ color: theme.colors.primary, textDecorationLine: 'underline' }}>
            {bare ? reviewAllLabel(reviewAll) : ` · ${reviewAllLabel(reviewAll)}`}
          </Text>
        </TouchableRipple>
      ) : null}
      {counts.delayedOutside ? (
        <Button compact onPress={next.takeDelayedOutside}>{DELAYED_OUTSIDE}</Button>
      ) : null}
    </View>
  );
}

/**
 * Continue inside the focus's panel, as the board holds it: the board names
 * several studies, so its bottom bar holds no press. `web-app/pages/practice/board/`.
 */
export function ContinueInPanel({ next, inFocus = false }: { next: Next; inFocus?: boolean }) {
  return (
    <View style={{ gap: space[1] }}>
      {/* a panel press reads at a lower weight than a page's act */}
      <Button
        mode="contained-tonal"
        icon="play"
        style={{ alignSelf: 'flex-start' }}
        disabled={!next.ready}
        onPress={next.start}
      >
        {continueLabel(next.acted)}
      </Button>
      <CountsLine next={next} bare={inFocus} start />
    </View>
  );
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
