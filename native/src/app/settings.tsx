import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
  SYNC_HEADING,
  THIS_PHONE,
  COPY,
  SAVE,
  SAVED,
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
import { BottomBar, styles, SyncLine, Press, ScreenHeader } from '@/ui/common';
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
  const [saved, setSaved] = useState(false);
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
  const valid = study.valid && hourOk && deviceOk;
  const changed = form.device !== st.settings.device || hour !== st.settings.reminderHour || study.changed.length > 0;

  const save = async () => {
    if (!valid) return;
    await st.updateSettings({
      ...st.settings,
      device: form.device,
      reminderHour: hour,
    });
    for (const name of study.changed) await st.setSetting(name, study.values[name]);
    setSaved(true);
    st.requestSync(0);
  };

  const field = (key: keyof typeof form, label: string, numeric = false) => (
    // the row names the field, so the field carries its label for a screen reader alone
    <TextInput
      mode="outlined"
      dense
      accessibilityLabel={label}
      style={{ width: numeric ? 88 : 160 }}
      value={form[key]}
      onChangeText={(v) => {
        setSaved(false);
        setForm({ ...form, [key]: v });
      }}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType={numeric ? 'number-pad' : 'default'}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScreenHeader title={SETTINGS} note={[SETTINGS_NOTE]} />
      <KeyboardAwareScrollView
        // a focused field stays above the bar as well as the keyboard
        bottomOffset={120}
        // room under the last setting for the bar over it
        contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 120 }]}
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
          <SettingsRow label={DEVICE_NAME} sub={!deviceOk ? <HelperText type="error">{DEVICE_NAME_RULE}</HelperText> : undefined}>
            {field('device', DEVICE_NAME)}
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
              sub={!study.ok[name] ? <HelperText type="error">{settingRange(name)}</HelperText> : settingRange(name)}
            >
              {field(name, SETTING_LABEL[name], true)}
            </SettingsRow>
          ))}
          <SettingsRow
            label={REMINDER_HOUR}
            sub={!hourOk ? <HelperText type="error">{REMINDER_HOUR_RULE}</HelperText> : undefined}
          >
            {field('reminderHour', REMINDER_HOUR, true)}
          </SettingsRow>
        </SettingsSection>
        <SettingsSection title={SYNC_HEADING}>
          <SettingsRow label={SYNC_NOW} sub={<SyncLine sync={st.sync} />}>
            <Button mode="outlined" compact icon="sync" disabled={st.sync.running} onPress={() => st.requestSync(0)}>
              {SYNC_NOW}
            </Button>
          </SettingsRow>
          {waiting ? <SettingsRow label={waitingToSend(waiting)} /> : null}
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
        {st.hasToken ? <YourRecord me={me} /> : null}
      </KeyboardAwareScrollView>
      {/* the screen's act, saving what the fields hold */}
      <BottomBar bottom={insets.bottom} above={saved ? <Text variant="bodySmall">{SAVED}</Text> : undefined}>
        <Press onPress={save} disabled={!valid || !changed}>
          {SAVE}
        </Press>
      </BottomBar>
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
