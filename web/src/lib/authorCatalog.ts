import { loadSnapshot, type Snapshot } from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'

export function useAuthorCatalog() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const author = me.data?.author
  const book = useLoaded(async (signal) => {
    if (!author) return { data: null }
    const { data, error } = await api.GET('/api/author/knowledge/snapshot', { signal })
    return data === undefined ? { error } : { data: loadSnapshot(data as Snapshot) }
  }, author ? 'author-snapshot' : 'author-unknown')
  return { me, book }
}
