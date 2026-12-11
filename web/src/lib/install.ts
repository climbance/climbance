import { useSyncExternalStore } from 'react'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

let offer: InstallPrompt | undefined
let installed = false

// The browser can offer installation before the learner opens Settings.
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    offer = event as InstallPrompt
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    offer = undefined
  })
}

const standalone = '(display-mode: standalone)'

function subscribe(change: () => void) {
  const media = window.matchMedia(standalone)
  media.addEventListener('change', change)
  window.addEventListener('appinstalled', change)
  return () => {
    media.removeEventListener('change', change)
    window.removeEventListener('appinstalled', change)
  }
}

function isInstalled() {
  return (
    installed ||
    window.matchMedia(standalone).matches ||
    ('standalone' in navigator && navigator.standalone === true)
  )
}

export function useInstalled() {
  return useSyncExternalStore(subscribe, isInstalled, () => true)
}

export async function showInstallPrompt() {
  const prompt = offer
  if (!prompt) return false
  // Each offer is good for one press, even when the user dismisses it.
  offer = undefined
  try {
    await prompt.prompt()
    return true
  } catch {
    return false
  }
}
