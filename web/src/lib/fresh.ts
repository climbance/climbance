import { useSyncExternalStore } from 'react'

// A failed lazy import reaches Broke, where the learner chooses when to reload.
export function registerOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const register = () => {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .catch(() => {}) // A failed install leaves the current build usable.
  }
  register()
  window.addEventListener('online', register)
}

function subscribe(change: () => void) {
  navigator.serviceWorker?.addEventListener('controllerchange', change)
  return () => navigator.serviceWorker?.removeEventListener('controllerchange', change)
}

export function useShellReady() {
  return useSyncExternalStore(subscribe, () => !!navigator.serviceWorker?.controller, () => false)
}
