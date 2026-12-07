import type { ReactNode } from 'react'

// every refusal and failure a page reads, the same wherever it shows: a
// failed load, a refused press, a sync that did not reach the engine
export function ErrorLine({ children, title, id }: { children: ReactNode; title?: string; id?: string }) {
  return (
    <p id={id} className="text-meta text-destructive" title={title}>
      {children}
    </p>
  )
}
