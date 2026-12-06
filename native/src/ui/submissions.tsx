import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Text, TouchableRipple, useTheme } from 'react-native-paper';

import {
  CODE_HEADING,
  FAILURE_ERROR,
  FAILURE_EXPECTED,
  FAILURE_RETURNED,
  NO_SUBMISSIONS,
  OF,
  REVIEW_SUBMISSION,
  REVIEWED,
  submissionRead,
  submissionRows,
} from '@climb/core';
import { useEngine } from '@/lib/useEngine';
import { ReviewSheet } from '@/ui/claim';
import { CodeBlock, Loaded, styles } from '@/ui/common';
import { space } from '@/ui/tokens';
import { outcomeColor, Value } from '@/ui/verdict';

// the problem's submissions on the phone, as the web's Submissions tab holds
// them: `web-app/pages/problems/problem/`, Submissions

/** The user's submissions on the problem, newest first; a press opens one. */
export function SubmissionList({
  problemId,
  version,
  onOpen,
}: {
  problemId: string;
  // bumped by a submission or a review, so the list reads again
  version: number;
  onOpen: (attemptId: string) => void;
}) {
  const theme = useTheme();
  const loaded = useEngine('/api/problems/{problem_id}/submissions', { problem_id: problemId });
  const { reload } = loaded;
  const [now] = useState(() => Date.now());
  useEffect(() => {
    if (version > 0) reload();
  }, [version, reload]);
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <Loaded of={OF.submissions} state={loaded}>
      {(rows) =>
        rows.length === 0 ? (
          <Text variant="bodySmall" style={muted}>
            {NO_SUBMISSIONS}
          </Text>
        ) : (
          <View>
            {submissionRows(rows, now).map((row) => (
              <TouchableRipple key={row.id} accessibilityRole="button" onPress={() => onOpen(row.id)}>
                <View style={{ paddingVertical: space[2], gap: space[0.5] }}>
                  <View style={styles.row}>
                    <Text
                      variant="titleSmall"
                      style={{ flex: 1, color: outcomeColor(row.outcome, theme.dark, theme.colors.error) }}
                    >
                      {row.title}
                    </Text>
                    <Text variant="bodySmall" style={muted}>
                      {row.cases}
                    </Text>
                  </View>
                  <Text variant="bodySmall" style={muted}>
                    {[row.when, ...row.marks, row.time, row.reviewed ? REVIEWED : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </TouchableRipple>
            ))}
          </View>
        )
      }
    </Loaded>
  );
}

/** One submission whole: its verdict, its first failing case, its code, and its review. */
export function SubmissionDetail({
  attemptId,
  names,
  drilled,
  onReviewed,
}: {
  attemptId: string;
  names: string[] | null;
  drilled: string | null;
  onReviewed: () => void;
}) {
  const theme = useTheme();
  const loaded = useEngine('/api/attempts/{attempt_id}', { attempt_id: attemptId });
  const [reviewing, setReviewing] = useState(false);
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <Loaded of={OF.submission} state={loaded}>
      {(read) => {
        const view = submissionRead(read, names);
        return (
          <ScrollView contentContainerStyle={{ gap: space[2] }}>
            <Text variant="titleMedium" style={{ color: outcomeColor(view.outcome, theme.dark, theme.colors.error) }}>
              {view.title}
            </Text>
            <Text variant="bodySmall" style={muted}>
              {[view.cases, view.submitted, view.time, ...view.marks].filter(Boolean).join(' · ')}
            </Text>
            {read.attempt.assistance == null ? (
              read.reviewed ? (
                <Text variant="bodySmall" style={muted}>
                  {REVIEWED}
                </Text>
              ) : (
                <Button mode="outlined" compact style={{ alignSelf: 'flex-start' }} onPress={() => setReviewing(true)}>
                  {REVIEW_SUBMISSION}
                </Button>
              )
            ) : null}
            {view.failure ? (
              <View style={{ gap: space[1] }}>
                <Text
                  variant="labelLarge"
                  style={{ color: outcomeColor(view.failure.outcome, theme.dark, theme.colors.error) }}
                >
                  {view.failure.title}
                </Text>
                {view.failure.inputs.map((one) => (
                  <Value key={one.name} label={`${one.name} =`} text={one.text} />
                ))}
                {view.failure.returnedText !== null ? (
                  <Value label={FAILURE_RETURNED} text={view.failure.returnedText} />
                ) : null}
                <Value label={FAILURE_EXPECTED} text={view.failure.expectedText} />
                {view.failure.error ? <Value label={FAILURE_ERROR} text={view.failure.error} /> : null}
              </View>
            ) : null}
            {view.code ? (
              <View style={{ gap: space[1] }}>
                <Text variant="bodySmall" style={muted}>
                  {CODE_HEADING}
                </Text>
                <CodeBlock code={view.code} />
              </View>
            ) : null}
            {reviewing ? (
              <ReviewSheet
                attemptId={attemptId}
                drilled={drilled}
                onDone={(saved) => {
                  setReviewing(false);
                  if (saved) {
                    loaded.reload();
                    onReviewed();
                  }
                }}
              />
            ) : null}
          </ScrollView>
        );
      }}
    </Loaded>
  );
}
