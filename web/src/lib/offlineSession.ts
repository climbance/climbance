// This hint selects a local copy. Only the server can authorize a request.
const key = 'climb:offline-session'

type Session = { user: string; expires: number }

export function savedSession(): Session | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof saved?.user === 'string' && Number.isFinite(saved.expires)) return saved
  } catch {
    // Storage may be disabled. Require an online session in that case.
  }
  return null
}

export function rememberSession(user: string, response: Response) {
  const expires = Date.parse(response.headers.get('x-session-expires') ?? '')
  try {
    if (expires > Date.now()) {
      localStorage.setItem(key, JSON.stringify({ user, expires }))
    } else {
      forgetSession()
    }
  } catch {
    // A full store must not leave the previous account selected.
    forgetSession()
  }
}

export function forgetSession() {
  try {
    localStorage.removeItem(key)
  } catch {
    // No offline copy can be selected without storage.
  }
}

// Also recheck after restoring a frozen tab. A session can outlive the maximum timer.
export function watchSession(user: string, invalidate: () => void) {
  let timer: number | undefined
  function check() {
    window.clearTimeout(timer)
    const session = savedSession()
    if (session?.user !== user || session.expires <= Date.now()) return invalidate()
    timer = window.setTimeout(check, Math.min(session.expires - Date.now(), 2 ** 31 - 1))
  }
  function storage(event: StorageEvent) {
    if (event.key === key || event.key === null) check()
  }
  window.addEventListener('storage', storage)
  window.addEventListener('pageshow', check)
  document.addEventListener('visibilitychange', check)
  check()
  return () => {
    window.clearTimeout(timer)
    window.removeEventListener('storage', storage)
    window.removeEventListener('pageshow', check)
    document.removeEventListener('visibilitychange', check)
  }
}
