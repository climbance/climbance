import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, IconButton, SegmentedButtons, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CLOCK_PAUSED,
  CLOCK_RUNNING,
  CLOCK_SOLVED,
  editorOpening,
  RESTORE_SOLVE,
  ALL_SUBMISSIONS,
  SUBMISSIONS,
  sittingRefused,
  type Draft,
  submitLabel,
  submittingNote,
  type components,
  OF,
  PROBLEM_FALLBACK,
  SITTING_STATEMENT,
  SITTING_CODE,
  keyboardToggle,
  PROBLEM_RETIRED,
  moveTimer,
  solveClock,
  timedAfter,
  RequestQueue,
  nextRung,
  boardEarned,
  problemCards,
  rungAfter,
  rungEarned,
  techniqueLabel,
  solvedActs,
  solvedView,
  type SolvedAct,
  submitPractice,
  type Timed,
  type TimerMove,
  timerControls,
  timerLabel,
  timerState,
  problemFacts,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { draftOf, keepDraft } from '@/lib/sitting';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { BusyButton, BusyNote } from '@/ui/busy';
import { ErrorLine, Loaded, styles, ScreenHeader } from '@/ui/common';
import { palette, radius, space } from '@/ui/tokens';
import { CodeEditor, type EditorHandle } from '@/ui/editor';
import type { Key } from '@/lib/keys';
import { KeyPad } from '@/ui/keys';
import { Markdown } from '@/ui/markdown';
import { ReportProblem } from '@/ui/report';
import { SubmissionDetail, SubmissionList } from '@/ui/submissions';
import { Badge } from '@/ui/rows';
import { SolvedPanel } from '@/ui/solved';
import { ElapsedClock, SubmissionVerdict } from '@/ui/verdict';

type Served = components['schemas']['Served'];
type Carry = components['schemas']['Carry'];
type Submitted = components['schemas']['Submitted'];
type Studied = components['schemas']['Studied'];
type ListedCard = components['schemas']['ListedCard'];

/**
 * A problem's record and its statement, and the practice on it: the
 * statement, the editor and the submissions as three tabs, under one bar
 * holding the timer. Reading the statement mints nothing, and the timer runs
 * only on its press, as `api/sitting.md` gives.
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
  } = useLocalSearchParams<{ problem: string; technique?: string; card?: string }>();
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
      <ScreenHeader title={record?.title ?? PROBLEM_FALLBACK} mark />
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
          practises={
            card
              ? null
              : {
                  technique: technique ?? record.techniques[0] ?? null,
                  card: problemCards(listed.data ?? [], record.techniques, technique ?? null)[0] ?? null,
                }
          }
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
  practises,
  drilled,
  facts,
  onSubmitted,
  bottom,
}: {
  problemId: string;
  card: string | null;
  // outside a card: the technique and the card a solve names at last
  practises: { technique: string | null; card: ListedCard | null } | null;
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
  // the timer as the last press left it, over the one the statement came with
  const [timed, setTimed] = useState<Timed | null>(null);
  const [presses] = useState(() => new RequestQueue());
  const [moving, setMoving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);
  const [tab, setTab] = useState<'statement' | 'code' | 'submissions'>('statement');
  // the submission open in the Submissions tab, none while the list shows
  const [openedId, setOpened] = useState<string | null>(null);
  const [keys, setKeys] = useState(true);
  const [submissions, setSubmissions] = useState(0);
  // set by the restore press, and kept with the draft so a reopened screen keeps it
  const restored = useRef<boolean | null>(null);
  const editor = useRef<EditorHandle>(null);
  const onKey = useCallback((key: Key) => editor.current?.press(key), []);
  const [names, setNames] = useState<string[]>([]);
  const code = useRef<string | null>(null);

  const statement: Served | null = served.data;
  // stamped once it arrives: the clock counts on from that moment
  const [arrived, setArrived] = useState(0);
  useEffect(() => {
    if (statement) setArrived(now());
  }, [statement]);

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

  const timer = timed ? timed.timer : (statement?.timer ?? null);
  const clock = timerState(timer);
  const reading = timed ?? { elapsedSec: statement?.elapsed_sec ?? null, at: arrived };
  const solvedNow = submitted?.attempt.solved === true;
  const held = solveClock(timer, submitted);
  // a solve ends nothing: the screen offers its next act while the solving
  // sitting is open, `api/sitting.md`
  const settled = solvedNow || carry?.solving_open === true;
  // the card, read again after each submission, and as it was before the last
  const [studied, setStudied] = useState<Studied | null>(null);
  const [before, setBefore] = useState<Studied | null>(null);
  const [openedAt] = useState(() => Date.now());
  useEffect(() => {
    if (card === null) return;
    let live = true;
    void (async () => {
      const { data } = await engine(origin, await getToken()).GET('/api/cards/{slug}', {
        params: { path: { slug: card } },
      });
      if (live) setStudied(data ?? null);
    })();
    return () => {
      live = false;
    };
  }, [card, origin, submissions]);
  const after = settled && studied ? rungAfter(studied, problemId) : null;

  const client = useCallback(async () => engine(origin, await getToken()), [origin]);

  async function move(to: TimerMove) {
    setMoving(true);
    setRefused(null);
    await presses.run(async () => {
      const out = await moveTimer(await client(), problemId, device, timer, to, now);
      if (out.ok) setTimed(out.value);
      else setRefused(out.refused);
    });
    setMoving(false);
  }

  if (served.error || !statement || carry === undefined || kept === undefined)
    return (
      <View style={styles.page}>
        <Loaded of={OF.problem} state={{ data: null, error: served.error, reload: served.reload }}>
          {() => null}
        </Loaded>
      </View>
    );

  const opened = editorOpening(kept, null, carry, statement.signature);
  // this screen's own submission
  const verdict = submitted;
  const solve = carry?.solved_code ?? null;
  const acts = solvedActs({
    fromCard: card !== null,
    rung: after?.title ?? null,
    practises: practises?.card?.title ?? null,
  });
  const earned =
    card !== null
      ? studied
        ? rungEarned(before, studied, problemId, openedAt)
        : []
      : practises
        ? boardEarned(practises.card, practises.technique && techniqueLabel(practises.technique))
        : [];
  function act(to: SolvedAct['act']) {
    const slug = card ?? practises?.card?.slug ?? null;
    if (to === 'rung' && after && card !== null)
      router.replace({
        pathname: '/algorithms/problems/[problem]',
        params: { problem: after.problemId, card, ...(drilled ? { technique: drilled } : {}) },
      });
    else if (to === 'card' && slug !== null) router.navigate({ pathname: '/algorithms/cards/[slug]', params: { slug } });
    else router.navigate('/algorithms/problems');
  }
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
    setBefore(studied);
    const sent = await submitPractice(await client(), problemId, null, body);
    if (sent.ok) {
      setSubmitted(sent.value);
      // a solve stopped the timer: the clock holds the time to solve
      const clocked = timedAfter(sent.value, now());
      if (clocked) setTimed(clocked);
      setSubmissions((one) => one + 1);
      onSubmitted();
    } else setRefused(sent.refused);
    setRunning(false);
  }

  const toggleKeys = () => {
    setKeys(!keys);
    setTimeout(() => editor.current?.measure(), 100);
  };

  return (
    <View style={{ flex: 1, paddingBottom: bottom + 8 }}>
      {/* the timer is run from one bar above the tabs */}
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
        {/* untimed practice shows no clock: Start timer says it. A solve
            that stopped the timer leaves its time to solve */}
        {clock.none ? (
          held === null ? null : (
            <View accessibilityLabel={CLOCK_SOLVED}>
              <ElapsedClock elapsedSec={held} receivedAt={reading.at} running={false} />
            </View>
          )
        ) : (
          <ElapsedClock elapsedSec={reading.elapsedSec} receivedAt={reading.at} running={clock.running} />
        )}
        {clock.paused ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {CLOCK_PAUSED}
          </Text>
        ) : null}
        <View style={{ flex: 1 }} />
        {/* the timer's presses, as core picks them */}
        {timerControls(timer).map((one) => (
          <Button key={one.to} mode="outlined" compact disabled={moving} onPress={() => void move(one.to)}>
            {timerLabel(one.label)}
          </Button>
        ))}
      </View>
      {/* under the bar rather than in it: a rung's title does not fit beside the clock */}
      {settled && after && card !== null && !solvedNow ? (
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
        onValueChange={(value) => {
          setTab(value as 'statement' | 'code' | 'submissions');
          setOpened(null);
        }}
        style={{ marginHorizontal: space[3], marginVertical: space[1.5] }}
        buttons={[
          { value: 'statement', label: SITTING_STATEMENT, icon: 'text-box-outline' },
          { value: 'code', label: SITTING_CODE, icon: 'code-tags' },
          { value: 'submissions', label: SUBMISSIONS, icon: 'history' },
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
      {tab === 'submissions' ? (
        <View style={[styles.page, { flex: 1, paddingTop: space[1] }]}>
          {openedId === null ? (
            <ScrollView>
              <SubmissionList problemId={problemId} version={submissions} onOpen={setOpened} />
            </ScrollView>
          ) : (
            <>
              <Button mode="text" compact icon="arrow-left" style={{ alignSelf: 'flex-start' }}
                onPress={() => setOpened(null)}>
                {ALL_SUBMISSIONS}
              </Button>
              <SubmissionDetail
                key={openedId}
                attemptId={openedId}
                names={names}
              />
            </>
          )}
        </View>
      ) : null}
      <View style={{ flex: 1, display: tab === 'code' ? 'flex' : 'none' }}>
        <CodeEditor
          ref={editor}
          onNames={setNames}
          initial={opened.code}
          onChange={(typed) => {
            code.current = typed;
            void keepDraft(problemId, null, typed, restored.current ?? opened.restored);
          }}
        />
        <View style={[styles.row, { paddingHorizontal: space[2], paddingVertical: space[1.5], gap: space[2] }]}>
          <BusyButton mode={settled ? 'outlined' : 'contained'} onPress={() => void submit()} busy={running}>
            {submitLabel(settled)}
          </BusyButton>
          {running ? <BusyNote>{submittingNote(statement.cases ?? null)}</BusyNote> : null}
          {/* quiet, and marked on the attempt: a solve typed over a restored
              one is not an independent solve */}
          {solve !== null ? (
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
        {verdict && solvedNow ? (
          <ScrollView style={{ flexGrow: 0, maxHeight: 260 }} contentContainerStyle={{ paddingHorizontal: space[3] }}>
            <SolvedPanel view={solvedView(verdict, earned)} {...acts} onAct={act} />
          </ScrollView>
        ) : verdict ? (
          // the verdict sits under the editor: a failing case is read beside
          // the code that failed it
          <ScrollView style={{ flexGrow: 0, maxHeight: 220 }} contentContainerStyle={{ paddingHorizontal: space[3] }}>
            <SubmissionVerdict submitted={verdict} />
          </ScrollView>
        ) : null}
        {keys ? (
          <View style={{ paddingHorizontal: space[2], paddingTop: space[1.5] }}>
            <KeyPad lines names={names} onKey={onKey} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
