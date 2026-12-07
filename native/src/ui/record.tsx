import { Directory } from 'expo-file-system';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Button, TextInput, useTheme } from 'react-native-paper';

import {
  type components,
  confirmsDeletion,
  DELETE_ACCOUNT,
  DELETE_ACCOUNT_TITLE,
  DELETE_NOTE,
  DELETE_OPEN,
  deleteAccount,
  deleteAccountWarning,
  EXPORT_NOTE,
  EXPORTING,
  EXPORT,
  exportedRecord,
  KEEP_ACCOUNT,
  named,
  RECORD_FILE,
  recordSaved,
  YOUR_DATA,
} from '@climb/core';
import { engine } from '@/lib/engine';
import { getToken } from '@/lib/settings';
import { useStore } from '@/lib/store';
import { BusyButton } from '@/ui/busy';
import { ErrorLine } from '@/ui/common';
import { SettingsCard, SettingsRow, SettingsSection } from '@/ui/settingRows';
import { Sheet } from '@/ui/sheet';

type Me = components['schemas']['Me'];

const useClient = () => {
  const st = useStore();
  return async () => engine(st.settings.origin, await getToken());
};

/** The record exported as a file, and the account deleted with it, as the web's Settings page holds them. `sync` leads the card on the phone. */
export function YourData({ sync, signedIn }: { sync?: ReactNode; signedIn: boolean }) {
  const client = useClient();
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const exported = async () => {
    setSaid(null);
    setFailed(null);
    setExporting(true);
    const record = await exportedRecord(await client());
    setExporting(false);
    if (!record.ok) return setFailed(record.refused);
    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return; // the picker was dismissed
    }
    try {
      folder.createFile(RECORD_FILE, 'application/json').write(record.value);
      // Android names a picked folder by its volume too: `primary:Documents`
      setSaid(recordSaved(folder.name.split(/[:/]/).pop() ?? folder.name));
    } catch (reason) {
      setFailed(String(reason));
    }
  };

  return (
    <SettingsSection title={YOUR_DATA}>
      {sync}
      {signedIn ? (
        <SettingsRow
          label={EXPORT}
          sub={failed ? <ErrorLine>{failed}</ErrorLine> : exporting ? EXPORTING : (said ?? EXPORT_NOTE)}
        >
          <BusyButton mode="outlined" compact icon="download" busy={exporting} onPress={() => void exported()}>
            {EXPORT}
          </BusyButton>
        </SettingsRow>
      ) : null}
    </SettingsSection>
  );
}

export function DeleteAccount({ me }: { me: Me | undefined }) {
  const st = useStore();
  const theme = useTheme();
  const client = useClient();
  const [failed, setFailed] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);

  const deleted = async () => {
    setDeleting(true);
    const gone = await deleteAccount(await client(), typed);
    setDeleting(false);
    setAsking(false);
    if (!gone.ok) return setFailed(gone.refused);
    // forced: the outbox belongs to a log that no longer exists
    await st.signOut(true);
    router.replace('/login');
  };

  return (
    <>
      {/* set apart below every section: the one act here that cannot be undone */}
      <SettingsCard danger>
        <SettingsRow
          label={DELETE_ACCOUNT}
          tone="destructive"
          sub={failed ? <ErrorLine>{failed}</ErrorLine> : DELETE_NOTE}
        >
          <Button
            mode="contained"
            compact
            buttonColor={theme.colors.error}
            textColor={theme.colors.onError}
            disabled={!me}
            onPress={() => {
              setTyped('');
              setAsking(true);
            }}
          >
            {DELETE_OPEN}
          </Button>
        </SettingsRow>
      </SettingsCard>
      <Sheet
        visible={asking}
        onDismiss={() => setAsking(false)}
        title={DELETE_ACCOUNT_TITLE}
        note={deleteAccountWarning(named(me))}
        actions={
          <>
            <Button onPress={() => setAsking(false)}>{KEEP_ACCOUNT}</Button>
            <Button
              mode="contained"
              buttonColor={theme.colors.error}
              textColor={theme.colors.onError}
              disabled={!confirmsDeletion(typed, me) || deleting}
              onPress={() => void deleted()}
            >
              {DELETE_ACCOUNT}
            </Button>
          </>
        }
      >
        <TextInput
          mode="outlined"
          accessibilityLabel={DELETE_ACCOUNT}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </Sheet>
    </>
  );
}
