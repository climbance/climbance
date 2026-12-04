import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, View } from 'react-native';
import { Button, IconButton, SegmentedButtons, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CLOCK_PAUSED,
  CLOCK_UNTIMED,
  CLOCK_RUNNING,
  clockState,
  editorOpening,
  END_KEEP,
  endNote,
  END_TITLE,
  RESTORE_SOLVE,
  REVIEW_ATTEMPTS,
  SITTING_END,
  SITTING_ENDED,
  sittingBack,
  problemFrom,
  type ProblemFrom,
  sittingRefused,
  type Draft,
  submitLabel,
  type components,
  OF,
  PROBLEM_FALLBACK,
  SITTING_STATEMENT,
  SITTING_CODE,
  keyboardToggle,
  PROBLEM_RETIRED,
  type ClockMove,
  moveSitting,
  type Moved,
  PracticeClock,
  nextRung,
  nextRungAfter,
  sittingControls,
  submitToSitting,
  TOUCH_MS,
  touchSitting,
  problemFacts,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { draftOf, keepDraft } from '@/lib/sitting';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { ErrorLine, Loaded, styles, ScreenHeader } from '@/ui/common';
import { palette, radius, space } from '@/ui/tokens';
import { CodeEditor, type EditorHandle } from '@/ui/editor';
import { Sheet } from '@/ui/sheet';
import type { Key } from '@/lib/keys';
import { KeyPad } from '@/ui/keys';
import { Markdown } from '@/ui/markdown';
import { ReportProblem } from '@/ui/report';
import { ClaimSheet } from '@/ui/claim';
import { Badge } from '@/ui/rows';
import { ElapsedClock, SubmissionVerdict } from '@/ui/verdict';

type Served = components['schemas']['Served'];
type Carry = components['schemas']['Carry'];
type Submitted = components['schemas']['Submitted'];

/**
 * A problem's record and its statement, and the sitting on it: the statement
 * and the editor as two tabs, under one bar holding the clock. Reading the
 * statement mints nothing, and the first clock press or submission mints the
 * sitting, as `api/sitting.md` gives.
 */
// the platform's monotonic clock, which a reading's arrival is stamped with
const now = () => performance.now();

export default function ProblemScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const {
    problem = '',
    technique,
    card,
    from: listing,
  } = useLocalSearchParams<{ problem: string; technique?: string; card?: string; from?: string }>();
  const picked = useEngine('/api/problems/{problem_id}', { problem_id: problem });
  const listed = useEngine('/api/cards');
  // the cards only add their links, so a failed list reads as none, as on the web
  const error = picked.error;
  const cardsIn = listed.data !== null || listed.error !== null;
  const [now] = useState(() => Date.now());
  const record = picked.data;
  const shown = record ? problemFacts(record, listed.data ?? [], technique ?? null, now) : null;
  const muted = { color: theme.colors.onSurfaceVariant };

  const facts = shown ? (
    <>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Badge label={shown.difficulty} />
        <Text variant="bodySmall" style={muted}>
          {shown.techniques}
        </Text>
        <Text variant="bodySmall" style={muted}>
          {shown.tried}
        </Text>
      </View>
      {shown.cardsLabel ? (
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          <Text variant="bodySmall" style={muted}>
            {shown.cardsLabel}
          </Text>
          {shown.cards.map((one) => (
            <TouchableRipple
              key={one.slug}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/algorithms/cards/[slug]', params: { slug: one.slug } })}
            >
              <Text variant="bodySmall" style={{ color: theme.colors.primary }}>
                {one.title}
              </Text>
            </TouchableRipple>
          ))}
        </View>
      ) : null}
    </>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={record?.title ?? PROBLEM_FALLBACK} />
      {error || !record || !cardsIn ? (
        <View style={styles.page}>
          <Loaded
            of={OF.problem}
            state={{
              data: null,
              error,
              reload: () => {
                picked.reload();
                listed.reload();
              },
            }}
          >
            {() => null}
          </Loaded>
        </View>
      ) : record.retired ? (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 24 }]}>
          {facts}
          <Text variant="bodyMedium">{PROBLEM_RETIRED}</Text>
        </ScrollView>
      ) : (
        <SittingOn
          key={problem}
          problemId={problem}
          card={card ?? null}
          from={problemFrom(
            card ? { slug: card, title: listed.data?.find((one) => one.slug === card)?.title ?? null } : null,
            technique ?? null,
            listing === 'problems',
          )}
          drilled={technique ?? null}
          facts={facts}
          onSubmitted={picked.reload}
          bottom={insets.bottom}
        />
      )}
    </View>
  );
}

function SittingOn({
  problemId,
  card,
  from,
  drilled,
  facts,
  onSubmitted,
  bottom,
}: {
  problemId: string;
  card: string | null;
  from: ProblemFrom;
  // the technique the claim answers for: the card's own, or the pick's
  drilled: string | null;
  facts: ReactNode;
  // reads the problem's counts again, so they follow the verdict
  onSubmitted: () => void;
  bottom: number;
}) {
  const theme = useTheme();
  const { origin, device } = useStore().settings;
  // the statement comes with the sitting running on the problem, where one runs
  const served = useEngine('/api/problems/{problem_id}/statement', { problem_id: problemId });
  const [carry, setCarry] = useState<Carry | null | undefined>(undefined);
  // the draft as the screen opened, read once: the editor seeds once
  const [kept, setKept] = useState<Draft | null | undefined>(undefined);
  useEffect(() => {
    void draftOf(problemId).then(setKept);
  }, [problemId]);
  const [moved, setMoved] = useState<Moved | null>(null);
  const [actions] = useState(() => new PracticeClock());
  const accept = useCallback((reading: Moved) => {
    actions.accept(reading);
    setMoved(reading);
  }, [actions]);
  const [moving, setMoving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);
  const [tab, setTab] = useState<'statement' | 'code'>('statement');
  const [keys, setKeys] = useState(true);
  const [ending, setEnding] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [submissions, setSubmissions] = useState(0);
  // set by the restore press, and kept with the draft so a reopened screen keeps it
  const restored = useRef<boolean | null>(null);
  const editor = useRef<EditorHandle>(null);
  const onKey = useCallback((key: Key) => editor.current?.press(key), []);
  const [names, setNames] = useState<string[]>([]);
  const code = useRef<string | null>(null);

  // each reading of the statement is a reading of the sitting, stamped on arrival
  const statement: Served | null = served.data;
  useEffect(() => {
    if (statement?.sitting && !actions.latest) {
      accept({ sitting: statement.sitting, elapsedSec: statement.elapsed_sec, at: now() });
    }
  }, [accept, actions, statement]);

  // what a new sitting may open on, bounded by the card's run where the
  // problem came from a card. A carry that failed opens on the signature
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const { data } = await engine(origin, await getToken()).GET('/api/problems/{problem_id}/carry', {
          params: { path: { problem_id: problemId }, query: { card } },
        });
        if (live) setCarry(data ?? null);
      } catch {
        if (live) setCarry(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [origin, problemId, card]);

  // the running sitting comes with the statement, so the first render already
  // names it, and the editor seeds from that sitting's own draft
  const current = moved?.sitting ?? statement?.sitting ?? null;
  const sittingId = current?.id ?? null;
  const clock = clockState(current);
  const controls = sittingControls(clock, sittingId);
  const solvedNow = (submitted ?? statement?.last ?? null)?.attempt.solved === true;
  // a solve leaves the sitting running: `api/sitting.md`
  const settled = clock.ended || solvedNow;
  const [after, setAfter] = useState<{ problemId: string; title: string } | null>(null);
  useEffect(() => {
    if (!settled || card === null) return;
    void (async () => setAfter(await nextRungAfter(engine(origin, await getToken()), card, problemId)))();
  }, [settled, card, problemId, origin]);

  const client = useCallback(async () => engine(origin, await getToken()), [origin]);
  const refresh = useCallback(async (id: string) => {
    const read = await touchSitting(await client(), id, now);
    if (read.ok) accept(read.value);
  }, [accept, client]);

  useEffect(() => {
    if (sittingId === null || !controls.touch) return;
    const tick = setInterval(() => {
      void actions.run(async () => {
        if (AppState.currentState === 'active' && !actions.latest?.sitting.ended_at) await refresh(sittingId);
      });
    }, TOUCH_MS);
    return () => clearInterval(tick);
  }, [actions, sittingId, controls.touch, refresh]);

  const applyMove = useCallback(async (to: ClockMove, id: string | null, quiet: boolean) => {
    setMoving(true);
    if (!quiet) setRefused(null);
    try {
      const out = await moveSitting(await client(), problemId, device, id, to, now);
      if (out.minted) accept(out.minted);
      if (out.ok) {
        accept(out.value);
        return out.value;
      }
      if (!quiet) setRefused(out.refused);
      const target = out.minted?.sitting.id ?? id;
      if (target !== null) await refresh(target);
      return null;
    } finally {
      setMoving(false);
    }
  }, [accept, client, device, problemId, refresh]);

  function move(to: ClockMove) {
    return actions.run(() => applyMove(to, actions.latest?.sitting.id ?? sittingId, false));
  }

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      void actions.visibility(state !== 'active', current, (to, id) => applyMove(to, id, true));
    });
    return () => sub.remove();
  }, [actions, applyMove, current]);

  if (served.error || !statement || carry === undefined || kept === undefined)
    return (
      <View style={styles.page}>
        <Loaded of={OF.problem} state={{ data: null, error: served.error, reload: served.reload }}>
          {() => null}
        </Loaded>
      </View>
    );

  const opened = editorOpening(kept, sittingId, carry, statement.signature, statement.last ?? null);
  // this screen's own submission, else the one a reopened sitting reads back
  const verdict = submitted ?? statement.last ?? null;
  const solve = carry?.solved_code ?? null;
  // the user's own act: a solve is never carried, so it returns only here
  function restore() {
    if (solve === null) return;
    restored.current = true;
    editor.current?.replace(solve);
  }

  async function submit() {
    if (running) return;
    setRunning(true);
    setRefused(null);
    const body = { code: code.current ?? opened.code, restored: restored.current ?? opened.restored };
    await actions.run(async () => {
      const id = actions.latest?.sitting.id ?? sittingId;
      const sent = await submitToSitting(await client(), problemId, device, id, body, now);
      if (sent.minted) accept(sent.minted);
      if (sent.ok) {
        setSubmitted(sent.value.submitted);
        setSubmissions((one) => one + 1);
        onSubmitted();
        accept(sent.value.moved);
      } else setRefused(sent.refused);
    });
    setRunning(false);
  }

  const toggleKeys = () => {
    setKeys(!keys);
    setTimeout(() => editor.current?.measure(), 100);
  };

  return (
    <View style={{ flex: 1, paddingBottom: bottom + 8 }}>
      {/* the sitting is run from one bar above both tabs: the clock is what
          the solver is watched by */}
      <View style={[styles.row, { paddingHorizontal: space[3], paddingVertical: space[1], gap: space[2] }]}>
        {clock.running ? (
          <View
            accessibilityLabel={CLOCK_RUNNING}
            style={{
              width: 8,
              height: 8,
              borderRadius: radius(theme).full,
              backgroundColor: palette(theme.dark).running,
            }}
          />
        ) : null}
        {clock.untimed ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {CLOCK_UNTIMED}
          </Text>
        ) : moved ? (
          <ElapsedClock elapsedSec={moved.elapsedSec} receivedAt={moved.at} running={clock.running} />
        ) : null}
        {clock.paused && !clock.ended ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {CLOCK_PAUSED}
          </Text>
        ) : null}
        <View style={{ flex: 1 }} />
        {clock.ended ? (
          <>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {SITTING_ENDED}
            </Text>
            <Button mode={after ? 'outlined' : 'contained'} compact onPress={() => router.back()}>
              {sittingBack(from)}
            </Button>
          </>
        ) : (
          <>
            {/* one press for the clock: it starts a clock that never ran,
                resumes a paused one, and pauses a running one */}
            {controls.clock ? (
              <Button
                mode="outlined"
                compact
                disabled={moving}
                onPress={() => controls.clock && void move(controls.clock.to)}
              >
                {controls.clock.label}
              </Button>
            ) : null}
            <Button mode="outlined" compact disabled={moving || !controls.end} onPress={() => setEnding(true)}>
              {SITTING_END}
            </Button>
          </>
        )}
      </View>
      {/* under the bar rather than in it: a rung's title does not fit beside the clock */}
      {settled && after && card !== null ? (
        <View style={{ paddingHorizontal: space[3], paddingBottom: space[1] }}>
          <Button
            mode="contained"
            onPress={() =>
              router.replace({
                pathname: '/algorithms/problems/[problem]',
                params: { problem: after.problemId, card, ...(drilled ? { technique: drilled } : {}) },
              })
            }
          >
            {nextRung(after.title)}
          </Button>
        </View>
      ) : null}
      {refused ? (
        <View style={{ paddingHorizontal: space[3] }}>
          <ErrorLine>{sittingRefused(refused)}</ErrorLine>
        </View>
      ) : null}
      <SegmentedButtons
        value={tab}
        onValueChange={(value) => setTab(value as 'statement' | 'code')}
        style={{ marginHorizontal: space[3], marginVertical: space[1.5] }}
        buttons={[
          { value: 'statement', label: SITTING_STATEMENT, icon: 'text-box-outline' },
          { value: 'code', label: SITTING_CODE, icon: 'code-tags' },
        ]}
      />
      {/* the editor stays mounted under the statement, so a tab switch keeps
          what was typed */}
      <ScrollView
        style={{ display: tab === 'statement' ? 'flex' : 'none' }}
        contentContainerStyle={[styles.page, { paddingTop: space[1] }]}
      >
        {facts}
        <Markdown>{statement.statement}</Markdown>
        <ReportProblem problemId={problemId} />
      </ScrollView>
      <View style={{ flex: 1, display: tab === 'code' ? 'flex' : 'none' }}>
        <CodeEditor
          ref={editor}
          onNames={setNames}
          initial={opened.code}
          onChange={(typed) => {
            code.current = typed;
            void keepDraft(problemId, sittingId, typed, restored.current ?? opened.restored);
          }}
        />
        <View style={[styles.row, { paddingHorizontal: space[2], paddingVertical: space[1.5], gap: space[2] }]}>
          <Button mode="contained" onPress={() => void submit()} disabled={running || clock.ended}>
            {submitLabel(running)}
          </Button>
          {/* quiet, and marked on the attempt: a solve typed over a restored
              one is not an independent solve */}
          {solve !== null && !clock.ended ? (
            <Button mode="text" compact onPress={restore}>
              {RESTORE_SOLVE}
            </Button>
          ) : null}
          <IconButton
            icon={keys ? 'keyboard-close' : 'keyboard'}
            accessibilityLabel={keyboardToggle(keys)}
            style={{ marginLeft: 'auto' }}
            onPress={toggleKeys}
          />
        </View>
        {verdict ? (
          // the verdict sits under the editor: a failing case is read beside
          // the code that failed it
          <ScrollView style={{ flexGrow: 0, maxHeight: 220 }} contentContainerStyle={{ paddingHorizontal: space[3] }}>
            <SubmissionVerdict submitted={verdict} />
          </ScrollView>
        ) : null}
        {settled && verdict !== null && sittingId !== null && current?.assistance !== 'assisted' ? (
          <Button mode="text" compact style={{ alignSelf: 'flex-start', marginHorizontal: space[2] }}
            disabled={running} onPress={() => setReviewOpen(true)}>
            {REVIEW_ATTEMPTS}
          </Button>
        ) : null}
        {keys && !clock.ended ? (
          <View style={{ paddingHorizontal: space[2], paddingTop: space[1.5] }}>
            <KeyPad lines names={names} onKey={onKey} />
          </View>
        ) : null}
      </View>
      {reviewOpen && sittingId !== null ? (
        <ClaimSheet
          sittingId={sittingId}
          drilled={drilled}
          visible
          review
          onDone={() => setReviewOpen(false)}
        />
      ) : null}
      <Sheet
        visible={ending}
        onDismiss={() => setEnding(false)}
        title={END_TITLE}
        note={endNote(verdict !== null)}
        actions={
          <>
            <Button onPress={() => setEnding(false)}>{END_KEEP}</Button>
            <Button
              mode="contained"
              onPress={() => {
                setEnding(false);
                void move('end');
              }}
            >
              {SITTING_END}
            </Button>
          </>
        }
      />
    </View>
  );
}
