import { APP_HOME } from '@climb/core'

import { api, type Feature } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'

const KEY = 'climb.features'

export const AI_ENGINEERING = '/ai-engineering'

function remembered(): string[] | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return Array.isArray(kept) ? kept : null
  } catch {
    return null
  }
}

/** Signing out forgets them: the next user of the browser may have others. */
export function forgetFeatures(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // a browser refusing storage remembered none
  }
}

// the features the account names, and the last answer until this load's arrives:
// a menu entry added late would move the entries after it. The routes keep the
// guard, so a stale answer opens nothing. Null while neither is known
function useNamed(): readonly string[] | null {
  const me = useLoaded(async (signal) => {
    const answer = await api.GET('/api/me', { signal })
    try {
      if (answer.data) localStorage.setItem(KEY, JSON.stringify(answer.data.features))
    } catch {
      // a browser refusing storage costs the steady menu, not the entry
    }
    return answer
  }, 'me')
  return me.data?.features ?? remembered() ?? (me.error === undefined ? null : [])
}

export function useFeatures(): (feature: Feature) => boolean {
  const named = useNamed()
  return (feature) => named?.includes(feature) ?? false
}

/** Where the app opens: AI Engineering for a user the lab answers. */
export const homeOf = (features: readonly string[]) =>
  features.includes('lab') ? AI_ENGINEERING : APP_HOME

/** The user's home, null until the account's features are known. */
export function useHome(): string | null {
  const named = useNamed()
  return named && homeOf(named)
}
