const key = 'climb.login-path'

// Keep the requested route in this tab through the provider round trip.
export function rememberLoginPath() {
  try {
    sessionStorage.setItem(key, location.pathname + location.search + location.hash)
  } catch {
    // Sign-in still opens the overview when storage is unavailable.
  }
}

// Both the provider callback and the local login redirect to the root.
export function restoreLoginPath() {
  if (location.pathname !== '/' || location.search || location.hash) return
  try {
    const path = sessionStorage.getItem(key)
    if (!path) return
    sessionStorage.removeItem(key)
    const target = new URL(path, location.origin)
    if (target.origin !== location.origin) return
    if (!/^\/(ai-engineering|algorithms|knowledge|settings|author)(\/|$)/.test(target.pathname)) return
    history.replaceState(history.state, '', target)
  } catch {
    // The router handles the root normally if the saved path is unavailable.
  }
}
