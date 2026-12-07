import { LogOut, Smartphone } from 'lucide-react'
import { useState } from 'react'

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
import { SectionHeading } from '@/components/SectionHeading'
import { Panel } from '@/components/Panel'
import { SignedInDevices } from '@/components/SignedInDevices'
import { SendFeedback } from '@/components/SendFeedback'
import { SignOut } from '@/components/SignOut'
import { YourRecord } from '@/components/YourRecord'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { linesOf, loadedFrom, useKnowledge } from '@/knowledge/context'

const STUDY = STUDY_SETTINGS.map((name) => ({ name, label: SETTING_LABEL[name] }))

type Values = Record<SettingName, number>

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
      <section className="space-y-stack">
        <SectionHeading small title={FEEDBACK} />
        <SendFeedback />
      </section>
      {/* last: the one act on the page that cannot be undone */}
      <YourRecord me={me.data} />
    </section>
  )
}

function Account({ me }: { me: Me | undefined }) {
  const [apps, setApps] = useState(false)

  return (
    <section className="space-y-stack">
      <SectionHeading small title={ACCOUNT} />
      <Panel>
        <div className="flex flex-wrap items-center gap-stack">
          <dl className="min-w-0 grow basis-56 space-y-stack">
            <div className="space-y-0.5">
              <dt className="text-meta text-muted-foreground">{EMAIL_LABEL}</dt>
              <dd>{addressOf(me)}</dd>
              {me && connectedLine(me.accounts, me.email) && (
                <dd className="text-meta text-muted-foreground">{connectedLine(me.accounts, me.email)}</dd>
              )}
            </div>
            {me && (
              <div className="space-y-1">
                <dt className="text-meta text-muted-foreground">{USER_ID_FOR_SUPPORT}</dt>
                <dd className="flex min-w-0 items-center gap-2">
                  <code className="code-inline truncate font-mono">{me.user_id}</code>
                  <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(me.user_id)}>
                    {COPY}
                  </Button>
                </dd>
              </div>
            )}
          </dl>
          <Button variant="outline" onClick={() => setApps(true)}>
            <Smartphone />
            {SIGNED_IN_DEVICES}
          </Button>
          <SignOut>
            {(start) => (
              <Button variant="outline" onClick={start}>
                <LogOut />
                {SIGN_OUT}
              </Button>
            )}
          </SignOut>
        </div>
      </Panel>
      <SignedInDevices open={apps} onOpenChange={setApps} />
    </section>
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
    <section className="space-y-stack">
      <SectionHeading small title={STUDY_HEADING} />
      <Panel>
        {STUDY.map(({ name, label }) => (
          <div key={name} className="flex flex-wrap items-center gap-stack">
            <Label htmlFor={name} className="flex-1">
              {label}
            </Label>
            <Input
              id={name}
              inputMode="numeric"
              className="w-24 tabular-nums"
              value={typed[name]}
              aria-invalid={!ok[name]}
              aria-describedby={`${name}-range`}
              onChange={(event) => {
                setTyped({ ...typed, [name]: event.target.value })
                setSaid(null)
              }}
            />
            <span id={`${name}-range`} className="w-20 text-meta text-muted-foreground">
              {settingRange(name)}
            </span>
          </div>
        ))}
        <div className="flex items-center gap-stack">
          <Button disabled={!valid || changed.length === 0} onClick={() => void save()}>
            {SAVE}
          </Button>
          {said && <span className="text-meta text-muted-foreground">{said}</span>}
        </div>
      </Panel>
    </section>
  )
}

function texts(values: Values): Record<SettingName, string> {
  return Object.fromEntries(STUDY.map(({ name }) => [name, String(values[name])])) as Record<
    SettingName,
    string
  >
}
