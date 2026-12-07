import { LogOut } from 'lucide-react'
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
  SEND_FEEDBACK,
  COPY,
  SAVE,
  SAVED,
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
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { SettingsRow, SettingsRowButton, SettingsSection } from '@/components/SettingsRows'
import { SignedInDevices } from '@/components/SignedInDevices'
import { SendFeedback } from '@/components/SendFeedback'
import { SignOut } from '@/components/SignOut'
import { YourRecord } from '@/components/YourRecord'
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
  // held here: a save remounts the fields, and the line saying so outlives them
  const [said, setSaid] = useState<string | null>(null)
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')

  return (
    // one centred column: a page of standing choices reads down, not across
    <section className="mx-auto w-full max-w-180 space-y-section">
      <PageHeader small title={SETTINGS} note={SETTINGS_NOTE} />
      <Account me={me.data} />
      <Loaded of={OF.settings} state={loadedFrom(k, values)}>
        {/* a value another device set reaches the fields at its sync */}
        {(values) => (
          <Study key={JSON.stringify(values)} stored={values} said={said} onSaid={setSaid} />
        )}
      </Loaded>
      <SettingsSection title={FEEDBACK}>
        <SettingsRow label={SEND_FEEDBACK}>
          <SendFeedback />
        </SettingsRow>
      </SettingsSection>
      {/* last: the one act on the page that cannot be undone */}
      <YourRecord me={me.data} />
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

type StudyProps = {
  stored: Values
  said: string | null
  onSaid: (said: string | null) => void
}

function Study({ stored, said, onSaid: setSaid }: StudyProps) {
  const { add } = useKnowledge()
  const [typed, setTyped] = useState(() => texts(stored))

  const { values, ok, valid, changed } = studyForm(typed, stored)

  async function save() {
    for (const name of changed) await add('setting', { name, n: values[name] })
    setSaid(SAVED)
  }

  return (
    <SettingsSection title={STUDY_HEADING}>
      {STUDY.map(({ name, label }) => (
        <SettingsRow key={name} label={label} sub={settingRange(name)} htmlFor={name}>
          <Input
            id={name}
            inputMode="numeric"
            className="w-24 tabular-nums"
            value={typed[name]}
            aria-invalid={!ok[name]}
            onChange={(event) => {
              setTyped({ ...typed, [name]: event.target.value })
              setSaid(null)
            }}
          />
        </SettingsRow>
      ))}
      <SettingsRow label={said ?? ''}>
        <Button disabled={!valid || changed.length === 0} onClick={() => void save()}>
          {SAVE}
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}

function texts(values: Values): Record<SettingName, string> {
  return Object.fromEntries(STUDY.map(({ name }) => [name, String(values[name])])) as Record<
    SettingName,
    string
  >
}
