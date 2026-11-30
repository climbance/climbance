import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  JUDGE_NEXT,
  JUDGE_NONE,
  JUDGE_SUBMIT,
  JUDGE_TITLE,
  VERDICTS,
  type components,
  judge,
  judgeCorrection,
  judgeExample,
  nextJudged,
  separatingLines,
  verdictPassed,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useStore } from '@/lib/store';
import { BottomBar, CodeRows, ErrorLine, Press, ScreenHeader, styles, tones } from '@/ui/common';
import { FlawCall } from '@/ui/flaw';
import { font, radius, space } from '@/ui/tokens';

type JudgedItem = components['schemas']['JudgedItem'];
type JudgeDecided = components['schemas']['JudgeDecided'];

/** Judging a solution, as the web's page: `web-app/pages/cards/judging/`. */
export default function JudgeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const st = useStore();
  const { card } = useLocalSearchParams<{ card?: string }>();
  const [item, setItem] = useState<JudgedItem | null | undefined>(undefined);
  const [clean, setClean] = useState(false);
  const [tapped, setTapped] = useState<number | null>(null);
  const [decided, setDecided] = useState<JudgeDecided | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      const next = await nextJudged(engine(st.settings.origin, await getToken()), card ?? null);
      if (!live) return;
      if (next.ok) setItem(next.value);
      else setRefused(next.refused);
    })();
    return () => {
      live = false;
    };
  }, [card, round, st.settings.origin]);

  const send = async (line: number | null) => {
    if (!item) return;
    const answered = await judge(engine(st.settings.origin, await getToken()), item.item_id, line);
    if (answered.ok) setDecided(answered.value);
    else setRefused(answered.refused);
  };

  // Next clears the answer in the press itself, and the effect fetches
  const another = () => {
    setClean(false);
    setTapped(null);
    setDecided(null);
    setRefused(null);
    setRound((one) => one + 1);
  };

  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={item ? item.template_title : JUDGE_TITLE} note={[item ? item.card_title : null]} />
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 160 }]}>
        {refused ? <ErrorLine>{refused}</ErrorLine> : null}
        {item === null ? <Text style={muted}>{JUDGE_NONE}</Text> : null}
        {item ? (
          <>
            <Text style={muted}>{item.asks}</Text>
            <Text style={{ fontFamily: font.mono }}>{judgeExample(item.example)}</Text>
            <View
              style={{
                borderRadius: radius(theme).xl,
                overflow: 'hidden',
                backgroundColor: theme.colors.surfaceVariant,
              }}
            >
              {item.lines.map((line, index) => {
                const number = index + 1;
                const flawed = decided?.line === number;
                return (
                  <Pressable
                    key={number}
                    disabled={decided !== null}
                    onPress={() => {
                      setTapped(number);
                      setClean(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`line ${number}: ${line}`}
                    style={{
                      flexDirection: 'row',
                      gap: space[2],
                      paddingVertical: 3,
                      paddingHorizontal: space[2],
                      backgroundColor: tapped === number ? theme.colors.secondaryContainer : undefined,
                      borderLeftWidth: flawed ? 4 : 0,
                      borderLeftColor: theme.colors.error,
                    }}
                  >
                    <Text style={[{ fontFamily: font.mono, width: 22, textAlign: 'right' }, muted]}>{number}</Text>
                    <CodeRows
                      text={line}
                      mono={{ fontFamily: font.mono, color: theme.colors.onSurface }}
                      style={{ flex: 1 }}
                      selectable={false}
                    />
                  </Pressable>
                );
              })}
            </View>
            {!decided ? (
              <FlawCall
                on={clean}
                onClean={() => {
                  setClean(true);
                  setTapped(null);
                }}
              />
            ) : null}
            {decided ? (
              <View style={{ gap: space[1] }}>
                <Text
                  variant="titleSmall"
                  style={{ color: verdictPassed(decided.verdict) ? tones(theme.dark).done : theme.colors.error }}
                >
                  {VERDICTS[decided.verdict]}
                </Text>
                {judgeCorrection(decided) ? (
                  <>
                    <Text style={muted}>{judgeCorrection(decided)?.label}</Text>
                    <Text style={{ fontFamily: font.mono }}>{judgeCorrection(decided)?.code.trim()}</Text>
                  </>
                ) : null}
                {separatingLines(decided).map((line) => (
                  <Text key={line} style={{ fontFamily: font.mono }}>
                    {line}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      {item ? (
        <BottomBar bottom={insets.bottom}>
          {decided ? (
            <Press onPress={another}>{JUDGE_NEXT}</Press>
          ) : (
            <Press disabled={!clean && tapped === null} onPress={() => void send(clean ? null : tapped)}>
              {JUDGE_SUBMIT}
            </Press>
          )}
        </BottomBar>
      ) : null}
    </View>
  );
}
