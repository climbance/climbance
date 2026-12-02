import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, TextInput, useTheme } from 'react-native-paper';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type Catalog,
  certById,
  certExam,
  examChoice,
  certExamRule,
  CERT_EXAM_MISSING,
  CERT_EXAM_START,
  examOpening,
  examModule,
  levelExam,
  levelName,
  levels,
  openLevel,
  EXAM_LEVEL,
  EXAM_MODULE,
  EXAM_NOTE,
  EXAM_SIZE,
  EXAM_TITLE,
  examModuleChoice,
  NO_MODULES,
  OF,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { useSavedSize } from '@/lib/useSavedSize';
import { BottomBar, fromCopy, Loaded, startExam, styles, Press, ScreenHeader } from '@/ui/common';
import { Toggle, Toggles } from '@/ui/toggle';
import { Heading } from '@/ui/rows';
import { space } from '@/ui/tokens';

// the choices wait for the copy, so the size and the focus they open on are the stored ones
export default function Exam() {
  const st = useStore();
  const theme = useTheme();
  const { cert } = useLocalSearchParams<{ cert?: string }>();
  const catalog = st.ready ? st.catalog : null;
  if (catalog && cert) return <CertChoice id={cert} catalog={catalog} />;
  if (catalog?.courses.length) return <Choices catalog={catalog} />;
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={EXAM_TITLE} />
      <View style={styles.page}>
        <Loaded of={OF.exam} state={fromCopy(st, catalog)} blank={NO_MODULES} blankWhen={(c) => !c.courses.length}>
          {() => null}
        </Loaded>
      </View>
    </View>
  );
}

// a certification exam's choices are its rule alone, read before the sample is drawn
function CertChoice({ id, catalog }: { id: string; catalog: Catalog }) {
  const st = useStore();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const found = certById(catalog, id);
  const b = found ? st.board(found.c.slug) : null;
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={found?.x.title ?? EXAM_TITLE} />
      <View style={styles.page}>
        {found && b ? (
          <>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {EXAM_NOTE}
            </Text>
            <Text variant="bodyLarge">{certExamRule(found.x.rule.size, found.x.rule.passShare)}</Text>
          </>
        ) : (
          <Text variant="bodyMedium">{CERT_EXAM_MISSING}</Text>
        )}
      </View>
      {found && b ? (
        <BottomBar bottom={insets.bottom}>
          <Press
            icon="play"
            onPress={() => {
              const plan = certExam(b, found.c, id);
              if (plan) startExam(st, plan);
            }}
          >
            {CERT_EXAM_START}
          </Press>
        </BottomBar>
      ) : null}
    </View>
  );
}

function Choices({ catalog }: { catalog: Catalog }) {
  const st = useStore();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const courses = catalog.courses;
  // opens on the focus, which the phone and the web share: `core-package/knowledge/queues.md`
  const [opening] = useState(() => examOpening(catalog, st.focus));
  const [selected, setCourse] = useState(opening.course);
  const course = examModule(catalog, selected);
  // a level the user picked, else the one the board opens on as it loads
  const [picked, setLevel] = useState<number | null>(opening.level);
  const [size, setSize] = useSavedSize();
  const { board } = st;
  const b = useMemo(() => (course === null ? null : board(course)), [board, course]);
  const lv = levels(catalog.rules);
  const level = picked ?? openLevel(b, lv);
  const choice = useMemo(() => examChoice(b, catalog.rules, level, size), [b, catalog, level, size]);

  const start = () => {
    if (!b || !choice.count) return;
    startExam(st, levelExam(b, level, choice.n));
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={EXAM_TITLE} />
      <ScrollView
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 96 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {EXAM_NOTE}
        </Text>
        <Heading sub title={EXAM_MODULE} />
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {courses.map((c) => (
            <Toggle key={c.slug} on={course === c.slug} onPress={() => setCourse(c.slug)}>
              {examModuleChoice(c)}
            </Toggle>
          ))}
        </View>
        <Heading sub title={EXAM_LEVEL} />
        <Toggles>
          {lv.map((l) => (
            <Toggle key={l} on={level === l} onPress={() => setLevel(l)}>
              {levelName(catalog.rules, l)}
            </Toggle>
          ))}
        </Toggles>
        <TextInput mode="outlined" label={EXAM_SIZE} value={size} onChangeText={setSize} keyboardType="number-pad" />
      </ScrollView>
      <BottomBar bottom={insets.bottom}>
        <Press icon="play" disabled={!choice.count} onPress={start}>
          {choice.label}
        </Press>
      </BottomBar>
    </KeyboardAvoidingView>
  );
}
