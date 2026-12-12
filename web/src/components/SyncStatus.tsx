import { CloudAlert, CloudOff } from 'lucide-react'

import { SECTION_KNOWLEDGE, syncErrorSummary } from '@climb/core'
import { Button } from '@/components/ui/button'
import { useShellReady } from '@/lib/fresh'
import { savedSession } from '@/lib/offlineSession'
import { useKnowledge } from '@/knowledge/context'

export function SyncDetails({ availability = false }: { availability?: boolean }) {
  const { outbox, sync, snapshot, user } = useKnowledge()
  const ready = useShellReady()
  const saved = availability && ready && !!snapshot && savedSession()?.user === user
  const last = sync.lastAt && new Date(sync.lastAt).toLocaleString(undefined, {
    dateStyle: 'short', timeStyle: 'short',
  })
  return (
    <div className="flex flex-wrap gap-x-3 text-meta text-muted-foreground">
      {saved && <span>{SECTION_KNOWLEDGE} available offline</span>}
      {outbox > 0 && <span>{outbox} {outbox === 1 ? 'change' : 'changes'} pending</span>}
      {last && <span>Last synced {last}</span>}
      {!snapshot && <span>{sync.running ? 'Checking saved material…' : 'Connect to save study material on this device.'}</span>}
      {!!snapshot && !last && <span>First sync incomplete</span>}
    </div>
  )
}

export function SyncStatus() {
  const { offline, sync, resync } = useKnowledge()
  if (!offline && !sync.error) return null
  const Icon = offline ? CloudOff : CloudAlert
  return (
    <div className="flex flex-wrap items-center gap-x-3 border-b bg-card px-gutter py-1">
      <div role="status" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 text-meta">
        <span className="flex items-center gap-1.5 font-medium">
          <Icon aria-hidden className="size-4" />
          {offline ? 'Offline' : syncErrorSummary(sync.error ?? '')}
        </span>
        <SyncDetails />
      </div>
      <Button size="compact" variant="ghost" disabled={sync.running} onClick={() => void resync()}>
        Retry sync
      </Button>
    </div>
  )
}
