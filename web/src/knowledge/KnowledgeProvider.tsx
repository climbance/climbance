import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { described, SyncLoop, syncDelay } from '@climb/core'

import { api, LOGIN } from '@/api/client'
import { Copy, eraseCopy, type Held } from '@/knowledge/copy'
import { KnowledgeContext, type Knowledge, type Leave, type SyncState } from '@/knowledge/context'
import { engine } from '@/knowledge/transport'
import { eraseDrafts } from '@/lib/draft'

export function KnowledgeProvider({ children }: { children: ReactNode }) {
  const copy = useRef<Copy | null>(null)
  const mounted = useRef(false)
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<string | null>(null)
  const [text, setText] = useState<string | undefined>()
  const [records, setRecords] = useState<Held[]>([])
  const [outbox, setOutbox] = useState(0)
  const [sync, setSync] = useState<SyncState>({ running: false, error: null, lastAt: null })

  const reread = useCallback(async (one: Copy) => {
    const [snapshot, held, pending] = await Promise.all([
      one.snapshot(),
      one.records(),
      one.outbox(),
    ])
    if (copy.current !== one) return
    setText(snapshot)
    setRecords(held)
    setOutbox(pending)
  }, [])

  // one pass, reporting its state; the loop decides when it runs: `SyncLoop`
  const runOnce = useCallback(async () => {
    if (!mounted.current) return
    setSync((x) => ({ ...x, running: true, error: null }))
    let one = copy.current
    try {
      if (!one) {
        const { data, error } = await api.GET('/api/me')
        if (!mounted.current) return
        if (!data) throw new Error(described(error))
        setUser(data.user_id)
        one = await Copy.open(data.user_id, engine(data.user_id), () => window.location.reload())
        if (!mounted.current) return one.close()
        copy.current = one
        const lastAt = (await one.lastSync()) ?? null
        setSync((x) => ({ ...x, lastAt }))
        await reread(one)
        setReady(true)
      }
      const synced = await one.sync()
      if (copy.current !== one) return
      setSync({ running: false, error: null, lastAt: new Date().toISOString() })
      if (synced.contentChanged || synced.logChanged) await reread(one)
      else setOutbox(await one.outbox())
    } catch (error) {
      if (!mounted.current) return
      if (one && copy.current === one) await reread(one)
      setSync((x) => ({ ...x, running: false, error: String(error) }))
      throw error
    }
  }, [reread])
  // the loop lives as long as the provider, and always runs the newest pass
  const [loop] = useState(() => new SyncLoop(async () => {}))
  useEffect(() => loop.use(runOnce), [loop, runOnce])
  useEffect(() => () => loop.stop(), [loop])
  const runSync = useCallback(() => loop.now(), [loop])
  const schedule = useCallback((delay: number) => loop.request(delay), [loop])

  useEffect(() => {
    mounted.current = true
    schedule(0)
    const online = () => schedule(0)
    window.addEventListener('online', online)
    // records another device wrote reach the schedule before the next pick
    const visible = () => document.visibilityState === 'visible' && schedule(0)
    document.addEventListener('visibilitychange', visible)
    return () => {
      mounted.current = false
      window.removeEventListener('online', online)
      document.removeEventListener('visibilitychange', visible)
      copy.current?.close()
      copy.current = null
    }
  }, [schedule])

  const add = useCallback(
    async (kind: string, line: object) => {
      const one = copy.current
      if (!one) throw new Error('the copy is not open yet')
      const held = await one.add(kind, line)
      setRecords((xs) => [...xs, held])
      setOutbox((n) => n + 1)
      schedule(syncDelay(kind))
    },
    [schedule],
  )

  const leave = useCallback(
    async (action: Leave) => {
      const one = copy.current
      let owner: string
      if (typeof action === 'string') {
        if (!one) throw new Error('Account data is still loading. Try signing out again.')
        owner = one.user
        if (action === 'sync') {
          await runSync()
          const unsent = await one.outbox()
          if (unsent) return unsent
        }
        const { error, response } = await api.DELETE('/api/session', { params: { query: { user_id: owner } } })
        if (response.status === 409) window.location.reload()
        if (!response.ok) throw new Error(described(error))
      } else {
        owner = action.deletedUser
      }
      // Account deletion has already revoked the session.
      loop.stop()
      mounted.current = false
      one?.close()
      copy.current = null
      await eraseCopy(owner)
      eraseDrafts()
      window.location.assign(LOGIN)
      return 0
    },
    [runSync, loop],
  )

  // parsed once per snapshot: it weighs megabytes
  const snapshot = useMemo(() => (text ? (JSON.parse(text) as unknown) : null), [text])
  const value = useMemo<Knowledge>(
    () => ({ ready, user, snapshot, records, outbox, sync, resync: runSync, add, leave }),
    [ready, user, snapshot, records, outbox, sync, runSync, add, leave],
  )
  return <KnowledgeContext.Provider value={value}>{children}</KnowledgeContext.Provider>
}
