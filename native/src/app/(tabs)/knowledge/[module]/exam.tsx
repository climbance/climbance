import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, TextInput, useTheme } from 'react-native-paper';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type Catalog,
  knowledgeModuleSlug, type Course, MODULE_MISSING,
  examChoice,
  FOUNDATIONS,
  FOUNDATIONS_LEVEL,
  levelExam,
  EXAM_NOTE,
  EXAM_SIZE,
  OF,
} from '@climb/core';
import { useStore } from '@/lib/store';
import { useSavedSize } from '@/lib/useSavedSize';
import { BottomBar, fromCopy, Loaded, startExam, styles, Press, ScreenHeader } from '@/ui/common';
import { space } from '@/ui/tokens';

// the choices wait for the copy, so the size reflects the stored setting
export default function Exam() {
  const st = useStore();
  const theme = useTheme();
  const { module } = useLocalSearchParams<{ module: string }>();
  const catalog = st.ready ? st.catalog : null;
  const c = catalog?.courses.find((c) => c.slug === knowledgeModuleSlug(module));
  if (c && catalog) return <Choices catalog={catalog} c={c} />;
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader statusBarHeight={0} title={`${FOUNDATIONS} exam`} />
      <View style={styles.page}>
        <Loaded of={OF.exam} state={fromCopy(st, catalog)} blank={MODULE_MISSING} blankWhen={() => true}>
          {() => null}
        </Loaded>
      </View>
    </View>
  );
}

function Choices({ catalog, c }: { catalog: Catalog; c: Course }) {
  const st = useStore();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useSavedSize();
  const { board } = st;
  const b = board(c.slug);
  const choice = useMemo(() => examChoice(b, catalog.rules, FOUNDATIONS_LEVEL, size), [b, catalog, size]);

  const start = () => {
    if (!b || !choice.count) return;
    startExam(st, levelExam(b, FOUNDATIONS_LEVEL, choice.n));
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader statusBarHeight={0} title={`${FOUNDATIONS} exam`} />
      <ScrollView
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 96 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {EXAM_NOTE}
        </Text>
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
