import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

const positions = new Map<string, number>()

// The browser can only restore as far as the loading placeholder is tall.
// Restore after the list has rendered, using the position for this history entry.
export function useListScroll(ready: boolean) {
  const { key } = useLocation()
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    if (!ready) return
    const saved = positions.get(key)
    if (navigation === 'POP' && saved !== undefined) {
      window.scrollTo({ top: saved, behavior: 'instant' })
    }
    const remember = () => positions.set(key, window.scrollY)
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [key, navigation, ready])
}
