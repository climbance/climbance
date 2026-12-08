import { createContext, useContext, useEffect } from 'react'

// a practice screen hides the navigation and the sidebar while it is mounted:
// `web-app/design-system.md`. The frame stays mounted, so a running test keeps its state
export const PracticeContext = createContext<(on: boolean) => void>(() => {})

export function usePracticeScreen() {
  const set = useContext(PracticeContext)
  useEffect(() => {
    set(true)
    return () => set(false)
  }, [set])
}
