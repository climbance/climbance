import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, RadioButton, Text, useTheme } from 'react-native-paper';

import {
  attemptCode,
  attemptLine,
  CLAIM_CONFIDENCE,
  CLAIM_CONFIDENCE_NOTE,
  CLAIM_DECLINE,
  CLAIM_NOTE,
  CLAIM_QUESTION,
  CLAIM_TITLE,
  claimDeclined,
  claimDefault,
  claimMissing,
  claimRefused,
  claimToggled,
  type Confidence,
  CONFIDENCES,
  LABEL_OPTIONAL,
  LABEL_QUESTION,
  MODE_GLOSS,
  REVIEW_SUBMISSION,
  REVIEW_SUBMISSION_NOTE,
  saveLabel,
  sendClaim,
  type components,
  OF,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useStore } from '@/lib/store';
import { useEngine } from '@/lib/useEngine';
import { CodeBlock, ErrorLine, Loaded } from '@/ui/common';
import { Sheet } from '@/ui/sheet';
import { Toggle, Toggles } from '@/ui/toggle';
import { Heading } from '@/ui/rows';
import { space } from '@/ui/tokens';

type Asked = components['schemas']['Asked'];
type FailureMode = components['schemas']['FailureMode'];

/** Every unclaimed attempt of a stored sitting in turn, a cold one's at its end. */
export function ClaimSheet({
  sittingId,
  drilled,
  visible,
  onDone,
}: {
  sittingId: string;
  drilled: string | null;
  visible: boolean;
  onDone: () => void;
}) {
  const loaded = useEngine(visible ? '/api/sittings/{sitting_id}/unclaimed' : null, { sitting_id: sittingId });
  const [answered, setAnswered] = useState(0);
  const attempts = loaded.data?.attempts ?? [];
  const finished = loaded.data != null && answered >= attempts.length;

  useEffect(() => {
    if (visible && finished) onDone();
  }, [visible, finished, onDone]);

  const asked = attempts[answered];
  return (
    <Sheet
      visible={visible && !finished}
      onDismiss={onDone}
      title={CLAIM_TITLE}
      note={CLAIM_NOTE}
    >
      {!loaded.data || !asked ? (
        <Loaded of={OF.claim} state={{ ...loaded, data: null }}>
          {() => null}
        </Loaded>
      ) : (
        <ClaimForm
          // a fresh form per attempt, so no answer carries over to the next
          key={asked.attempt.id}
          asked={asked}
          position={attemptLine(answered, attempts.length, asked.attempt)}
          code={attemptCode(answered, attempts.length, asked.attempt)}
          techniques={loaded.data.techniques}
          drilled={drilled}
          onClaimed={() => setAnswered(answered + 1)}
        />
      )}
    </Sheet>
  );
}

/** One submission's review, from its own read: the techniques it used and why it went as it did. */
export function ReviewSheet({
  attemptId,
  drilled,
  onDone,
}: {
  attemptId: string;
  drilled: string | null;
  // whether the claim was saved, so the submission reads again
  onDone: (saved: boolean) => void;
}) {
  const loaded = useEngine('/api/attempts/{attempt_id}', { attempt_id: attemptId });
  const read = loaded.data;
  return (
    <Sheet visible onDismiss={() => onDone(false)} title={REVIEW_SUBMISSION} note={REVIEW_SUBMISSION_NOTE}>
      {!read ? (
        <Loaded of={OF.claim} state={{ ...loaded, data: null }}>
          {() => null}
        </Loaded>
      ) : (
        <ClaimForm
          asked={{ attempt: read.attempt, modes: read.modes ?? [] }}
          position={null}
          code={null}
          techniques={read.techniques ?? []}
          drilled={drilled}
          onClaimed={() => onDone(true)}
        />
      )}
    </Sheet>
  );
}

function ClaimForm({
  asked,
  position,
  code,
  techniques,
  drilled,
  onClaimed,
}: {
  asked: Asked;
  // which of the sitting's attempts this is; none for one submission's review
  position: string | null;
  code: string | null;
  techniques: string[];
  drilled: string | null;
  onClaimed: () => void;
}) {
  const theme = useTheme();
  const { origin } = useStore().settings;
  const [chosen, setChosen] = useState<string[]>(() => claimDefault(drilled, techniques));
  const [declined, setDeclined] = useState(false);
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const [mode, setMode] = useState<FailureMode | null>(null);
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const missing = claimMissing(chosen, declined, confidence);
  const id = asked.attempt.id;

  // the claim first, then the label where a mode was picked, as core sends them
  async function send() {
    if (!confidence) return;
    setSending(true);
    setRefused(null);
    const refusal = await sendClaim(engine(origin, await getToken()), id, { chosen, declined, confidence, mode });
    setSending(false);
    if (refusal) setRefused(refusal);
    else onClaimed();
  }

  return (
    <View style={{ gap: space[3] }}>
      {position ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {position}
        </Text>
      ) : null}
      {code !== null ? <CodeBlock code={code} verbatim /> : null}
      <Heading sub title={CLAIM_QUESTION} />
      <View>
        {techniques.map((technique) => (
          <Checkbox.Item
            key={technique}
            label={technique}
            mode="android"
            position="leading"
            labelStyle={{ textAlign: 'left' }}
            disabled={declined}
            status={chosen.includes(technique) ? 'checked' : 'unchecked'}
            onPress={() => setChosen(claimToggled(chosen, technique))}
          />
        ))}
        <Checkbox.Item
          label={CLAIM_DECLINE}
          mode="android"
          position="leading"
          labelStyle={{ textAlign: 'left' }}
          status={declined ? 'checked' : 'unchecked'}
          onPress={() => {
            const next = claimDeclined(declined, chosen);
            setDeclined(next.declined);
            setChosen(next.chosen);
          }}
        />
      </View>
      <Heading sub title={CLAIM_CONFIDENCE} />
      <Toggles>
        {CONFIDENCES.map((one) => (
          <Toggle key={one} on={confidence === one} onPress={() => setConfidence(one)}>
            {one}
          </Toggle>
        ))}
      </Toggles>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {CLAIM_CONFIDENCE_NOTE}
      </Text>
      {asked.modes.length > 0 ? (
        <>
          <Heading sub title={LABEL_QUESTION} />
          <RadioButton.Group value={mode ?? ''} onValueChange={(value) => setMode(value as FailureMode)}>
            {asked.modes.map((one) => (
              <RadioButton.Item
                key={one}
                value={one}
                mode="android"
                position="leading"
                label={`${one} · ${MODE_GLOSS[one]}`}
                labelStyle={{ textAlign: 'left' }}
              />
            ))}
          </RadioButton.Group>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {LABEL_OPTIONAL}
          </Text>
        </>
      ) : null}
      {refused ? <ErrorLine>{claimRefused(refused)}</ErrorLine> : null}
      {missing ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {missing}
        </Text>
      ) : null}
      <Button
        mode="contained"
        onPress={() => void send()}
        disabled={missing !== null || sending}
      >
        {saveLabel(sending)}
      </Button>
    </View>
  );
}
