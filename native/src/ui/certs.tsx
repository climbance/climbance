import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Text, useTheme, type MD3Theme } from 'react-native-paper';

import {
  type Board,
  STUDY_SUBTOPIC, type StartScope,
  CERT_TAKE_EXAM,
  CERT_TO_COVER,
  certConditions, knowledgeModuleSegment,
  type CertState,
  type CertStatus,
  type Course,
  CLOSE,
} from '@climb/core';
import { Sheet } from '@/ui/sheet';
import { Heading } from '@/ui/rows';
import { styles, tones } from './common';
import { space } from '@/ui/tokens';

export function stateColor(state: CertState, theme: MD3Theme): string {
  const tone = tones(theme.dark);
  return {
    earned: tone.done,
    needs_refresh: tone.open,
    ready: theme.colors.primary,
    in_progress: theme.colors.secondary,
    locked: theme.colors.onSurfaceDisabled,
    empty: theme.colors.outlineVariant,
    not_certified: theme.colors.onSurfaceVariant,
    insufficient_pool: tone.open,
  }[state];
}

export function CertSheet(props: {
  c: Course;
  b: Board;
  id: string;
  states: Map<string, CertStatus>;
  onClose: () => void;
  onPractice: (s: StartScope) => void;
}) {
  const { c, b, id, states, onClose, onPractice } = props;
  const status = states.get(id);
  const theme = useTheme();
  const x = c.certs?.get(id);
  const v = certConditions(b, c, id, states);
  if (!x || !status || !v) return null;
  // the rule reads first, as on the web: `web-app/pages/knowledge/certifications/`
  const take = () => {
    onClose();
    router.push({ pathname: '/knowledge/[module]/exam', params: { module: knowledgeModuleSegment(c.slug), cert: id } });
  };
  const check = (ok: boolean, text: string) => (
    <Text variant="bodyMedium" key={text}>
      <Text style={{ color: ok ? tones(theme.dark).done : theme.colors.error }}>{ok ? '✓ ' : '✗ '}</Text>
      {text}
    </Text>
  );
  return (
    <Sheet
      visible
      onDismiss={onClose}
      title={x.title}
      actions={
        <>
          <Button onPress={onClose}>{CLOSE}</Button>
          {v.offersExam ? (
            <Button mode="contained" icon="trophy-outline" onPress={take}>
              {CERT_TAKE_EXAM}
            </Button>
          ) : null}
        </>
      }
    >
      <View style={{ gap: space[1.5] }}>
        <Text variant="labelLarge" style={{ color: stateColor(status.state, theme) }}>
          {v.label}
        </Text>
        {v.note ? <Text variant="bodyMedium">{v.note}</Text> : null}
        {v.progressNote ? (
          <Text variant="bodySmall" style={{ marginTop: space[2], color: theme.colors.onSurfaceVariant }}>
            {v.progressNote}
          </Text>
        ) : null}
        {v.checks.map((x) => check(x.ok, x.text))}
        {v.short.length ? <Heading sub title={CERT_TO_COVER} /> : null}
        {v.short.map((g) => (
          <View key={g.sub} style={styles.row}>
            <Text variant="bodyMedium" style={{ flex: 1 }}>
              {g.line}
            </Text>
            <Button
              compact
              icon="play"
              onPress={() => {
                onClose();
                onPractice({ course: c.slug, topic: g.topic, sub: g.sub });
              }}
            >
              {STUDY_SUBTOPIC}
            </Button>
          </View>
        ))}
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: space[1] }}>
          {v.scope}
        </Text>
      </View>
    </Sheet>
  );
}
