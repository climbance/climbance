import { Check, LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  ACCOUNT,
  accountLabel,
  COPIED,
  devicesCounted,
  providerLine,
  middleCut,
  USER_ID,
  USER_ID_NOTE,
  FEEDBACK,
  FEEDBACK_NOTE,
  HELP,
  COPY,
  SAVED,
  SAVED_MS,
  settingNote,
  setting,
  SETTING_LABEL,
  settingRange,
  SETTINGS,
  SIGN_OUT,
  SIGNED_IN_DEVICES,
  STUDY as STUDY_HEADING,
  STUDY_SETTINGS,
  studyForm,
  type SettingName,
  type SettingRecord,
  SETTINGS_NOTE,
  OF,
} from '@climb/core'

import { api, type Me } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { SettingsRow, SettingsRowButton, SettingsSection } from '@/components/SettingsRows'
import { SignedInDevices } from '@/components/SignedInDevices'
import { SendFeedback } from '@/components/SendFeedback'
import { SignOut } from '@/components/SignOut'
import { DeleteAccount, YourData } from '@/components/YourRecord'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { linesOf, loadedFrom, useKnowledge } from '@/knowledge/context'

const STUDY = STUDY_SETTINGS.map((name) => ({ name, label: SETTING_LABEL[name] }))

type Values = Record<SettingName, number>

const COPIED_MS = 2000

export function SettingsPage() {
  const k = useKnowledge()
  const records = linesOf<SettingRecord>(k.records, 'setting')
  const values = Object.fromEntries(
    STUDY.map(({ name }) => [name, setting(records, name)]),
  ) as Values
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')

  return (
    // one centred column: a page of standing choices reads down, not across
    <section className="mx-auto w-full max-w-180 space-y-section">
      <PageHeader small title={SETTINGS} note={SETTINGS_NOTE} />
      <Account me={me.data} />
      <Loaded of={OF.settings} state={loadedFrom(k, values)}>
        {(values) => <Study stored={values} />}
      </Loaded>
      <YourData />
      <SettingsSection title={HELP}>
        <SettingsRow label={FEEDBACK} sub={FEEDBACK_NOTE}>
          <SendFeedback size="sm" />
        </SettingsRow>
      </SettingsSection>
      {/* last: the one act on the page that cannot be undone */}
      <DeleteAccount me={me.data} />
    </section>
  )
}

function Account({ me }: { me: Me | undefined }) {
  const [apps, setApps] = useState(false)
  // read again as the dialog closes, since a revoke there changes the count
  const devices = useLoaded((signal) => api.GET('/api/devices', { signal }), `device-count-${apps}`)

  return (
    <>
      <SettingsSection title={ACCOUNT}>
        <SettingsRow label={accountLabel(me)} sub={me && providerLine(me.accounts, me.email)} />
        {me && (
          <SettingsRow label={USER_ID} sub={USER_ID_NOTE}>
            <code className="code-inline font-mono" title={me.user_id}>
              {middleCut(me.user_id)}
            </code>
            <CopyButton text={me.user_id} />
          </SettingsRow>
        )}
        <SettingsRowButton
          label={SIGNED_IN_DEVICES}
          aside={devices.data && devicesCounted(devices.data.length)}
          onClick={() => setApps(true)}
        />
        <SignOut>
          {(start) => <SettingsRowButton label={SIGN_OUT} icon={<LogOut />} onClick={start} />}
        </SignOut>
      </SettingsSection>
      <SignedInDevices open={apps} onOpenChange={setApps} />
    </>
  )
}

// says Copied for a moment, so a press that changes nothing visible still answers
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const done = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(done)
  }, [copied])
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
    >
      {copied ? COPIED : COPY}
    </Button>
  )
}

// each field saves itself on leaving it, valid values alone: `web-app/pages/settings/`
function Study({ stored }: { stored: Values }) {
  const { add } = useKnowledge()
  const [typed, setTyped] = useState(() => texts(stored))
  const [editing, setEditing] = useState<SettingName | null>(null)
  const [saved, setSaved] = useState<SettingName | null>(null)
  const { values, ok, changed } = studyForm(typed, stored)

  // a value another device set reaches every field but the one being typed in
  const seen = JSON.stringify(stored)
  const [synced, setSynced] = useState(seen)
  if (synced !== seen) {
    setSynced(seen)
    setTyped({ ...texts(stored), ...(editing ? { [editing]: typed[editing] } : {}) })
  }
  useEffect(() => {
    if (!saved) return
    const done = setTimeout(() => setSaved(null), SAVED_MS)
    return () => clearTimeout(done)
  }, [saved])

  async function save(name: SettingName) {
    setEditing(null)
    if (!ok[name] || !changed.includes(name)) return
    await add('setting', { name, n: values[name] })
    setSaved(name)
  }

  return (
    <SettingsSection title={STUDY_HEADING}>
      {STUDY.map(({ name, label }) => (
        <SettingsRow key={name} label={label} sub={settingNote(name)} htmlFor={name}>
          {saved === name && (
            <span role="status" className="flex items-center gap-1 text-meta text-verdict-passed">
              {SAVED}
              <Check className="size-3.5" aria-hidden />
            </span>
          )}
          <div className="flex flex-col items-end gap-1">
            <Input
              id={name}
              inputMode="numeric"
              className="w-20 tabular-nums"
              value={typed[name]}
              aria-invalid={!ok[name]}
              aria-describedby={ok[name] ? undefined : `${name}-range`}
              onFocus={() => setEditing(name)}
              onChange={(event) => setTyped({ ...typed, [name]: event.target.value })}
              onBlur={() => void save(name)}
              onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
            />
            {!ok[name] && (
              <ErrorLine id={`${name}-range`}>{settingRange(name)}</ErrorLine>
            )}
          </div>
        </SettingsRow>
      ))}
    </SettingsSection>
  )
}

function texts(values: Values): Record<SettingName, string> {
  return Object.fromEntries(STUDY.map(({ name }) => [name, String(values[name])])) as Record<
    SettingName,
    string
  >
}
