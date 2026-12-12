const KEY = 'climb:theme'
const DARK = '(prefers-color-scheme: dark)'

export type Theme = 'system' | 'light' | 'dark'

function storedTheme(): Theme {
  try {
    const stored = localStorage.getItem(KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Storage can be disabled. Keep the choice for this page.
  }
  return 'system'
}

let theme = storedTheme()
const listeners = new Set<() => void>()

export function chosen() {
  return theme
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function apply() {
  document.documentElement.dataset.theme =
    theme === 'system' ? (matchMedia(DARK).matches ? 'dark' : 'light') : theme
}

export function choose(next: Theme) {
  theme = next
  apply()
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    // The in-memory choice still works until reload.
  }
  for (const listener of listeners) listener()
}

// Listen for the lifetime of the app, including screens without a theme menu.
export function follow() {
  const media = matchMedia(DARK)
  apply()
  media.addEventListener('change', apply)
  return () => media.removeEventListener('change', apply)
}
