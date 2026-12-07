import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, HelperText, SegmentedButtons, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ACCOUNT,
  connectedLine,
  FEEDBACK,
  addressOf,
  COPY,
  EMAIL_LABEL,
  USER_ID_FOR_SUPPORT,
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
import { useStore } from '@/lib/store';
import { useMe } from '@/ui/account';
import { BottomBar, styles, SyncLine, Press, ScreenHeader } from '@/ui/common';
import { SendFeedback } from '@/ui/feedback';
import { YourRecord } from '@/ui/record';
import { Heading } from '@/ui/rows';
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
    <TextInput
      mode="outlined"
      label={label}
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
        <Heading sub title={ACCOUNT} />
        <View style={styles.row}>
          {st.hasToken ? (
            <View style={{ flex: 1, minWidth: 0, gap: space[3] }}>
              <View>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {EMAIL_LABEL}
                </Text>
                <Text variant="bodyLarge">{addressOf(me)}</Text>
                {me && connectedLine(me.accounts, me.email) ? (
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {connectedLine(me.accounts, me.email)}
                  </Text>
                ) : null}
              </View>
              {me ? (
                <View style={{ gap: space[1] }}>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {USER_ID_FOR_SUPPORT}
                  </Text>
                  <View style={[styles.row, { minWidth: 0 }]}>
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={{ flexShrink: 1, fontFamily: font.mono, fontSize: 12 }}
                    >
                      {me.user_id}
                    </Text>
                    <Button mode="outlined" compact onPress={() => void Clipboard.setStringAsync(me.user_id)}>
                      {COPY}
                    </Button>
                  </View>
                </View>
              ) : null}
            </View>
          ) : (
            <Text variant="bodyMedium" style={{ flex: 1 }}>
              {NOT_SIGNED_IN}
            </Text>
          )}
          {st.hasToken ? (
            <Button mode="outlined" icon="logout" disabled={signOut.signing} onPress={signOut.start}>
              {SIGN_OUT}
            </Button>
          ) : null}
        </View>
        {/* the account's devices, offered where the web's Settings page offers them */}
        {st.hasToken ? (
          <Button
            mode="outlined"
            icon="cellphone-link"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => router.push('/devices')}
          >
            {SIGNED_IN_DEVICES}
          </Button>
        ) : null}
        <Button
          mode="text"
          icon="shield-account-outline"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => router.push('/privacy')}
        >
          {PRIVACY_LINK}
        </Button>
        <Button
          mode="text"
          icon="file-document-outline"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => router.push('/terms')}
        >
          {TERMS_LINK}
        </Button>
        {field('device', DEVICE_NAME)}
        {!deviceOk ? <HelperText type="error">{DEVICE_NAME_RULE}</HelperText> : null}
        {/* applied at once and kept apart from Save, as the web's switch is */}
        <Text variant="labelLarge">{COLOUR_SCHEME}</Text>
        <SegmentedButtons
          value={scheme.choice}
          onValueChange={(v) => scheme.choose(v as typeof scheme.choice)}
          buttons={SCHEME_CHOICES.map((x) => ({ value: x.value, label: x.label }))}
        />
        <Heading sub title={STUDY} />
        {/* the study settings in the order core lists them, as the web's page reads them */}
        {STUDY_SETTINGS.map((name) => (
          <Fragment key={name}>
            {field(name, SETTING_LABEL[name], true)}
            {!study.ok[name] ? <HelperText type="error">{settingRange(name)}</HelperText> : null}
          </Fragment>
        ))}
        {field('reminderHour', REMINDER_HOUR, true)}
        {!hourOk ? <HelperText type="error">{REMINDER_HOUR_RULE}</HelperText> : null}
        <View style={styles.row}>
          <Button mode="outlined" icon="sync" disabled={st.sync.running} onPress={() => st.requestSync(0)}>
            {SYNC_NOW}
          </Button>
        </View>
        <SyncLine sync={st.sync} />
        {waiting ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {waitingToSend(waiting)}
          </Text>
        ) : null}
        {st.hasToken ? (
          <>
            <Heading sub title={FEEDBACK} />
            <SendFeedback />
          </>
        ) : null}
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
