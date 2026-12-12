import { api } from '@/api/client'
import { described } from '@/api/useLoaded'
import { DEVICE, type Transport } from '@/knowledge/copy'
import { forgetSession } from '@/lib/offlineSession'
import { reported } from '@/lib/reported'

// A failed fetch can use the local session. An HTTP refusal cannot.
export async function verifySession() {
  if (!navigator.onLine) return null
  try {
    return await api.GET('/api/me', { cache: 'no-store' })
  } catch (error) {
    if (error instanceof TypeError) return null
    throw error
  }
}

// the engine's two knowledge endpoints, as the copy reads them
export function engine(user: string): Transport {
  return {
    async snapshot(etag) {
      const { response, data } = await api.GET('/api/knowledge/snapshot', {
        headers: etag ? { 'if-none-match': etag } : {},
        parseAs: 'text',
      })
      if (response.status === 304) return null
      if (data === undefined) throw new Error(`the snapshot answered ${response.status}`)
      return { text: data, etag: response.headers.get('etag') ?? '' }
    },
    async sync(records, since) {
      const { data, error, response } = await api.POST('/api/knowledge/sync', {
        body: { user_id: user, device: DEVICE, records, since },
      })
      if (data === undefined) {
        if (response.status === 409) {
          forgetSession()
          window.location.reload()
        }
        throw new Error(described(error))
      }
      return { user_id: data.user_id, records: data.records, cursor: data.cursor, refused: data.refused }
    },
    report: reported,
  }
}
