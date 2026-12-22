import { useEffect } from 'react'

const MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/**
 * Lands on the section the hash names once `ready`, and lands again as the page
 * above it changes height, until the reader moves: fonts and math load late.
 */
export function useHashLanding(hash: string, ready: boolean) {
  useEffect(() => {
    const target = hash && ready && document.getElementById(decodeURIComponent(hash.slice(1)))
    if (!target) return
    const land = () => target.scrollIntoView()
    land()
    const observer = new ResizeObserver(land)
    observer.observe(document.body)
    const stop = () => {
      observer.disconnect()
      for (const move of MOVES) window.removeEventListener(move, stop)
    }
    for (const move of MOVES) window.addEventListener(move, stop, { passive: true })
    return stop
  }, [hash, ready])
}
