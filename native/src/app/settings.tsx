import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, HelperText, SegmentedButtons, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ACCOUNT,
  accountLabel,
  COPIED,
  devicesCounted,
  middleCut,
  providerLine,
  USER_ID,
  USER_ID_NOTE,
  FEEDBACK,
  SEND_FEEDBACK,
  YOUR_DATA,
  THIS_PHONE,
  COPY,
  SAVED,
  SAVED_MS,
  settingNote,
  SETTING_LABEL,
  SETTINGS,
  SETTINGS_NOTE,
  settingRange,
  SIGN_OUT,
  STUDY,
  studyForm,
  SYNC_NOW,
  waitingToSend,
  PRIVACY_LINK,
  TERMS_LINK,
  DEVICE_NAME,
  DEVICE_NAME_RULE,
  REMINDER_HOUR,
  REMINDER_HOUR_RULE,
  NOT_SIGNED_IN,
  STUDY_SETTINGS,
  type SettingName,
  SIGNED_IN_DEVICES,
  validReminderHour,
  validDeviceName,
  COLOUR_SCHEME,
  SCHEME_CHOICES,
} from '@climb/core';
import * as DB from '@/lib/db';
import { useScheme } from '@/lib/scheme';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useStore } from '@/lib/store';
import { useMe } from '@/ui/account';
import { styles, SyncLine, ScreenHeader, tones } from '@/ui/common';
import { SendFeedback } from '@/ui/feedback';
import { YourRecord } from '@/ui/record';
import { SettingsRow, SettingsRowButton, SettingsSection } from '@/ui/settingRows';
import { useSignOut } from '@/ui/signout';
import { font, space } from '@/ui/tokens';

export default function SettingsScreen() {
  const st = useStore();
  const scheme = useScheme();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const signOut = useSignOut();
  const stored: Record<SettingName, number> = { new_per_day: st.newPerDay, exam_size: st.examSize };
  const [form, setForm] = useState({
    device: st.settings.device,
    new_per_day: String(st.newPerDay),
    exam_size: String(st.examSize),
    reminderHour: String(st.settings.reminderHour),
  });
  const [saved, setSaved] = useState<keyof typeof form | null>(null);
  const me = useMe();
  const devices = useDeviceCount();
  // the outbox, counted again whenever a sync moves it
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let live = true;
    void DB.pending().then((left) => {
      if (live) setWaiting(left.length);
    });
    return () => {
      live = false;
    };
  }, [st.sync]);

  useEffect(() => {
    setForm({
      device: st.settings.device,
      new_per_day: String(st.newPerDay),
      exam_size: String(st.examSize),
      reminderHour: String(st.settings.reminderHour),
    });
  }, [st.settings, st.newPerDay, st.examSize]);

  const study = studyForm({ new_per_day: form.new_per_day, exam_size: form.exam_size }, stored);
  const hour = Number(form.reminderHour);
  const hourOk = validReminderHour(hour);
  const deviceOk = validDeviceName(form.device);

  // each field saves itself on leaving it, valid values alone, as the web's do
  const save = async (key: keyof typeof form) => {
    if (key === 'device') {
      if (!deviceOk || form.device === st.settings.device) return;
      await st.updateSettings({ ...st.settings, device: form.device });
    } else if (key === 'reminderHour') {
      if (!hourOk || hour === st.settings.reminderHour) return;
      await st.updateSettings({ ...st.settings, reminderHour: hour });
    } else {
      if (!study.ok[key] || !study.changed.includes(key)) return;
      await st.setSetting(key, study.values[key]);
      st.requestSync(0);
    }
    setSaved(key);
  };
  useEffect(() => {
    if (!saved) return;
    const done = setTimeout(() => setSaved(null), SAVED_MS);
    return () => clearTimeout(done);
  }, [saved]);

  const field = (key: keyof typeof form, label: string, numeric = false) => (
    // the row names the field, so the field carries its label for a screen reader alone
    <TextInput
      mode="outlined"
      dense
      accessibilityLabel={label}
      style={{ width: numeric ? 88 : 160 }}
      value={form[key]}
      onChangeText={(v) => setForm({ ...form, [key]: v })}
      onBlur={() => void save(key)}
      onSubmitEditing={() => void save(key)}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType={numeric ? 'number-pad' : 'default'}
    />
  );

  const savedMark = (key: keyof typeof form) =>
    saved === key ? (
      <Text variant="bodySmall" accessibilityLiveRegion="polite" style={{ color: tones(theme.dark).done }}>
        {`${SAVED} ✓`}
      </Text>
    ) : null;

  // the phone's copy of the log, which leads the Your data card
  const syncRows = [
    <SettingsRow key="sync" label={SYNC_NOW} sub={<SyncLine sync={st.sync} />}>
      <Button mode="outlined" compact icon="sync" disabled={st.sync.running} onPress={() => st.requestSync(0)}>
        {SYNC_NOW}
      </Button>
    </SettingsRow>,
    waiting ? <SettingsRow key="waiting" label={waitingToSend(waiting)} /> : null,
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={SETTINGS} note={[SETTINGS_NOTE]} />
      <KeyboardAwareScrollView
        // a focused field stays above the bar as well as the keyboard
        bottomOffset={24}
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <SettingsSection title={ACCOUNT}>
          {st.hasToken ? (
            <SettingsRow label={accountLabel(me)} sub={me ? providerLine(me.accounts, me.email) : undefined} />
          ) : (
            <SettingsRow label={NOT_SIGNED_IN} />
          )}
          {me ? (
            <SettingsRow label={USER_ID} sub={USER_ID_NOTE}>
              <Text style={{ fontFamily: font.mono, fontSize: 12 }}>{middleCut(me.user_id)}</Text>
              <CopyButton text={me.user_id} />
            </SettingsRow>
          ) : null}
          {st.hasToken ? <SettingsRowButton
              label={SIGNED_IN_DEVICES}
              aside={devices === null ? undefined : devicesCounted(devices)}
              onPress={() => router.push('/devices')}
            /> : null}
          {st.hasToken ? (
            <SettingsRowButton label={SIGN_OUT} icon="logout" disabled={signOut.signing} onPress={signOut.start} />
          ) : null}
        </SettingsSection>
        <SettingsSection title={THIS_PHONE}>
          <SettingsRow label={DEVICE_NAME}>
            {savedMark('device')}
            {underError(field('device', DEVICE_NAME), deviceOk ? null : DEVICE_NAME_RULE)}
          </SettingsRow>
          {/* applied at once and kept apart from Save, as the web's switch is */}
          <SettingsRow label={COLOUR_SCHEME}>
            <SegmentedButtons
              value={scheme.choice}
              onValueChange={(v) => scheme.choose(v as typeof scheme.choice)}
              buttons={SCHEME_CHOICES.map((x) => ({ value: x.value, label: x.label }))}
            />
          </SettingsRow>
        </SettingsSection>
        <SettingsSection title={STUDY}>
          {/* the study settings in the order core lists them, as the web's page reads them */}
          {STUDY_SETTINGS.map((name) => (
            <SettingsRow
              key={name}
              label={SETTING_LABEL[name]}
              sub={settingNote(name)}
            >
              {savedMark(name)}
              {underError(field(name, SETTING_LABEL[name], true), study.ok[name] ? null : settingRange(name))}
            </SettingsRow>
          ))}
          <SettingsRow label={REMINDER_HOUR}>
            {savedMark('reminderHour')}
            {underError(field('reminderHour', REMINDER_HOUR, true), hourOk ? null : REMINDER_HOUR_RULE)}
          </SettingsRow>
        </SettingsSection>
        {st.hasToken ? (
          <SettingsSection title={FEEDBACK}>
            <SettingsRow label={SEND_FEEDBACK}>
              <SendFeedback />
            </SettingsRow>
            <SettingsRowButton label={PRIVACY_LINK} onPress={() => router.push('/privacy')} />
            <SettingsRowButton label={TERMS_LINK} onPress={() => router.push('/terms')} />
          </SettingsSection>
        ) : (
          <SettingsSection title={FEEDBACK}>
            <SettingsRowButton label={PRIVACY_LINK} onPress={() => router.push('/privacy')} />
            <SettingsRowButton label={TERMS_LINK} onPress={() => router.push('/terms')} />
          </SettingsSection>
        )}
        {/* last: the one act on the screen that cannot be undone */}
        {st.hasToken ? (
          <YourRecord me={me} sync={syncRows} />
        ) : (
          <SettingsSection title={YOUR_DATA}>{syncRows}</SettingsSection>
        )}
      </KeyboardAwareScrollView>
      {signOut.dialog}
    </View>
  );
}

const COPIED_MS = 2000;

// says Copied for a moment, so a press that changes nothing visible still answers
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const done = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(done);
  }, [copied]);
  return (
    <Button mode="outlined" compact onPress={() => void Clipboard.setStringAsync(text).then(() => setCopied(true))}>
      {copied ? COPIED : COPY}
    </Button>
  );
}

// the account's devices, counted again each time the screen comes back from the list
function useDeviceCount(): number | null {
  const { settings, hasToken } = useStore();
  const [count, setCount] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!hasToken) return;
      let live = true;
      void (async () => {
        try {
          const { data } = await engine(settings.origin, await getToken()).GET('/api/devices');
          if (live && data) setCount(data.length);
        } catch {
          // offline: the row shows no count
        }
      })();
      return () => {
        live = false;
      };
    }, [hasToken, settings.origin]),
  );
  return count;
}

// a field with the rule it breaks under it, as the web's field shows its range
function underError(field: ReactNode, error: string | null) {
  return (
    <View style={{ alignItems: 'flex-end', maxWidth: 200 }}>
      {field}
      {error ? (
        <HelperText type="error" padding="none" style={{ textAlign: 'right' }}>
          {error}
        </HelperText>
      ) : null}
    </View>
  );
}
