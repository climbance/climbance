import { Download, Trash2 } from 'lucide-react'
import { useState } from 'react'

import {
  confirmsDeletion,
  described,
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
  YOUR_DATA,
} from '@climb/core'

import { api, type Me } from '@/api/client'
import { ErrorLine } from '@/components/ErrorLine'
import { SettingsCard, SettingsRow, SettingsSection } from '@/components/SettingsRows'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useKnowledge } from '@/knowledge/context'

// the record exported as a file, and the account deleted with it: `concepts/log-records.md`
export function YourData() {
  const [failed, setFailed] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  async function exported() {
    setFailed(null)
    setExporting(true)
    const record = await exportedRecord(api)
    setExporting(false)
    if (!record.ok) return setFailed(record.refused)
    const url = URL.createObjectURL(new Blob([record.value], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: RECORD_FILE })
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <SettingsSection title={YOUR_DATA}>
      <SettingsRow
        label={EXPORT}
        sub={failed ? <ErrorLine>{failed}</ErrorLine> : exporting ? EXPORTING : EXPORT_NOTE}
      >
        <Button variant="outline" size="compact" busy={exporting} onClick={() => void exported()}>
          <Download />
          {EXPORT}
        </Button>
      </SettingsRow>
    </SettingsSection>
  )
}

export function DeleteAccount({ me }: { me: Me | undefined }) {
  const { leave } = useKnowledge()
  const [failed, setFailed] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function deleted() {
    setDeleting(true)
    const gone = await deleteAccount(api, typed)
    setDeleting(false)
    if (!gone.ok) {
      setAsking(false)
      return setFailed(gone.refused)
    }
    // forced: the outbox belongs to a log that no longer exists
    try {
      if (me) await leave({ deletedUser: me.user_id })
    } catch (error) {
      setAsking(false)
      setFailed(described(error))
    }
  }

  return (
    <>
      {/* set apart below every section: the one act here that cannot be undone */}
      <SettingsCard className="border border-destructive/30">
        <SettingsRow
          label={DELETE_ACCOUNT}
          tone="destructive"
          sub={failed ? <ErrorLine>{failed}</ErrorLine> : DELETE_NOTE}
        >
          <Button
            variant="destructive"
            size="compact"
            disabled={!me}
            onClick={() => {
              setTyped('')
              setAsking(true)
            }}
          >
            {DELETE_OPEN}
          </Button>
        </SettingsRow>
      </SettingsCard>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{DELETE_ACCOUNT_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>{deleteAccountWarning(named(me))}</AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            aria-label={DELETE_ACCOUNT}
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>{KEEP_ACCOUNT}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={!confirmsDeletion(typed, me) || deleting}
              onClick={() => void deleted()}
            >
              <Trash2 />
              {DELETE_ACCOUNT}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
