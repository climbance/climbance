import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { described, SyncLoop, syncDelay } from '@climb/core'

import { api, LOGIN, type Me } from '@/api/client'
import { Copy, eraseCopy, type Held } from '@/knowledge/copy'
import { KnowledgeContext, type Knowledge, type Leave, type SyncState } from '@/knowledge/context'
import { engine, verifySession } from '@/knowledge/transport'
import { forgetSession, rememberSession, savedSession, watchSession } from '@/lib/offlineSession'
import { eraseDrafts } from '@/lib/draft'
import { forgetFeatures } from '@/lib/features'

export function KnowledgeProvider({ children }: { children: ReactNode }) {
  const copy = useRef<Copy | null>(null)
  const mounted = useRef(false)
  const unwatch = useRef<() => void>(undefined)
  const [locked, setLocked] = useState(false)
  const [me, setMe] = useState<Me>()
  const [offline, setOffline] = useState(() => !navigator.onLine)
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

  const lock = useCallback(() => {
    mounted.current = false
    unwatch.current?.()
    copy.current?.close()
    copy.current = null
    setLocked(true)
  }, [])

  const reload = useCallback(() => {
    lock()
    window.location.reload()
  }, [lock])

  // Confirm ownership on every pass, including the first upload after an outage.
  const runOnce = useCallback(async () => {
    if (!mounted.current) return
    setSync((x) => ({ ...x, running: true }))
    let one = copy.current
    try {
      const before = savedSession()
      const answer = await verifySession()
      if (!mounted.current) return
      if (answer && !answer.data) {
        if (answer.response.status === 401) return lock() // the API client opens sign-in
        throw new Error(described(answer.error))
      }
      const saved = savedSession()
      // An in-flight response must never restore a session another tab just left.
      if (saved?.user !== before?.user || saved?.expires !== before?.expires) return reload()
      setOffline(!answer)
      let owner: string
      if (answer?.data) {
        owner = answer.data.user_id
        rememberSession(owner, answer.response)
        setMe(answer.data)
      } else {
        if (!saved || saved.expires <= Date.now()) {
          if (one) return reload()
          throw new Error('Connect to sign in and save study material on this device.')
        }
        owner = saved.user
      }
      if (one && one.user !== owner) return reload()
      if (!one) {
        if (!unwatch.current && savedSession()) unwatch.current = watchSession(owner, reload)
        if (!mounted.current) return
        one = await Copy.open(owner, engine(owner), reload)
        if (!mounted.current) return one.close()
        copy.current = one
        setUser(owner)
        const lastAt = (await one.lastSync()) ?? null
        setSync((x) => ({ ...x, lastAt }))
        await reread(one)
        setReady(true)
      }
      if (!answer) {
        setSync((x) => ({ ...x, running: false, error: 'Offline' }))
        // Retry a failed fetch even if the browser still reports a network.
        if (navigator.onLine) throw new Error('Offline')
        return
      }
      const synced = await one.sync()
      if (copy.current !== one) return
      setSync({ running: false, error: null, lastAt: new Date().toISOString() })
      if (synced.contentChanged || synced.logChanged) await reread(one)
      else setOutbox(await one.outbox())
    } catch (error) {
      if (!mounted.current) return
      if (error instanceof TypeError) setOffline(true)
      if (one && copy.current === one) await reread(one)
      setSync((x) => ({ ...x, running: false, error: String(error) }))
      throw error
    }
  }, [lock, reload, reread])
  // the loop lives as long as the provider, and always runs the newest pass
  const [loop] = useState(() => new SyncLoop(async () => {}, () => mounted.current))
  useEffect(() => loop.use(runOnce), [loop, runOnce])
  useEffect(() => () => loop.stop(), [loop])
  const runSync = useCallback(() => loop.now(), [loop])
  const schedule = useCallback((delay: number) => loop.request(delay), [loop])

  useEffect(() => {
    mounted.current = true
    schedule(0)
    const online = () => schedule(0)
    const disconnected = () => setOffline(true)
    window.addEventListener('offline', disconnected)
    window.addEventListener('online', online)
    // records another device wrote reach the schedule before the next pick
    const visible = () => document.visibilityState === 'visible' && schedule(0)
    document.addEventListener('visibilitychange', visible)
    return () => {
      mounted.current = false
      unwatch.current?.()
      window.removeEventListener('offline', disconnected)
      window.removeEventListener('online', online)
      document.removeEventListener('visibilitychange', visible)
      copy.current?.close()
      copy.current = null
    }
  }, [schedule])

  const add = useCallback(
    async (kind: string, line: object) => {
      const one = copy.current
      // Queue cleanup can run after a sign-out or account switch invalidated the copy.
      if (!mounted.current && kind === 'session') return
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
          if (copy.current !== one) throw new Error('The signed-in account changed.')
          const unsent = await one.outbox()
          if (unsent) return unsent
        }
        const { error, response } = await api.DELETE('/api/session', { params: { query: { user_id: owner } } })
        if (response.status === 409) {
          forgetSession()
          reload()
        }
        if (!response.ok) throw new Error(described(error))
      } else {
        owner = action.deletedUser
      }
      // Account deletion has already revoked the session.
      loop.stop()
      lock()
      forgetSession()
      await eraseCopy(owner)
      eraseDrafts()
      forgetFeatures()
      window.location.assign(LOGIN)
      return 0
    },
    [runSync, loop, lock, reload],
  )

  // parsed once per snapshot: it weighs megabytes
  const snapshot = useMemo(() => (text ? (JSON.parse(text) as unknown) : null), [text])
  const value = useMemo<Knowledge>(
    () => ({ ready, user, me, offline, snapshot, records, outbox, sync, resync: runSync, add, leave }),
    [ready, user, me, offline, snapshot, records, outbox, sync, runSync, add, leave],
  )
  if (locked) return null
  return <KnowledgeContext.Provider value={value}>{children}</KnowledgeContext.Provider>
}
