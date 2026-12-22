import { useEffect, type RefObject } from 'react'

/** Scrolls a sideways row until its selected link or tab is in view, clear of the edge fade. */
export function useMarkedInView(row: RefObject<HTMLElement | null>, deps: unknown[], fade: string) {
  useEffect(() => {
    const el = row.current
    const marked = el?.querySelector('[aria-current="page"], [aria-selected="true"]')
    if (!el || !marked) return
    // the row alone scrolls: scrollIntoView would move the page sideways too
    const margin = parseFloat(fade) * parseFloat(getComputedStyle(document.documentElement).fontSize)
    const align = () => {
      const [box, at] = [el.getBoundingClientRect(), marked.getBoundingClientRect()]
      const over = at.right + margin - box.right
      const under = box.left + margin - at.left
      if (over > 0) el.scrollBy({ left: over })
      else if (under > 0) el.scrollBy({ left: -under })
    }
    align()
    // the web font widens the labels after the first layout
    const observer = new ResizeObserver(align)
    observer.observe(marked)
    observer.observe(el)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
