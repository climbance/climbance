import { createContext, useContext } from 'react'

import { copyReading } from '@climb/core'

import type { Me } from '@/api/client'
import type { Held } from '@/knowledge/copy'

export interface SyncState {
  running: boolean
  error: string | null
  lastAt: string | null // when the last sync finished
}

export type Leave = 'sync' | 'discard' | { deletedUser: string }

export interface Knowledge {
  // false until the copy is read: a page then shows what the device held
  ready: boolean
  // the signed-in user the copy belongs to, once the session named one
  user: string | null
  me?: Me
  offline?: boolean
  snapshot: unknown
  records: Held[]
  outbox: number
  sync: SyncState
  resync: () => Promise<void>
  /** Keeps a record the user made, and sends it as `core-package/knowledge/store.md` times it. */
  add: (kind: string, line: object) => Promise<void>
  /** Returns the number of unsent records requiring confirmation before sign-out. */
  leave: (action: Leave) => Promise<number>
}

export const KnowledgeContext = createContext<Knowledge | null>(null)

export function useKnowledge(): Knowledge {
  const knowledge = useContext(KnowledgeContext)
  if (!knowledge) throw new Error('useKnowledge outside the KnowledgeProvider')
  return knowledge
}

/** The sync lines of one kind, in the shape the core reads. */
export function linesOf<T>(records: Held[], kind: string): T[] {
  return records.filter((one) => one.kind === kind).map((one) => one.line as unknown as T)
}

/** A page's reading of the copy, in the states `Loaded` renders. */
export function loadedFrom<T>(k: Knowledge, data: T | undefined) {
  const failed = k.offline && !k.snapshot
    ? 'Connect to sign in and save study material on this device.'
    : k.sync.error
  const { data: shown, error } = copyReading(k.ready, failed, data)
  // `data` as given once ready: a page may read a null as its content
  return { data: shown as T | undefined, error: error ?? undefined, retry: () => void k.resync() }
}
