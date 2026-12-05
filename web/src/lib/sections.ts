import { useCallback, useEffect, useState } from 'react'

import { sectionOpened, sectionToggled } from '@climb/core'

export type Item = { id: string; label: string }

// the section the reader is in, read from where each one sits rather than
// from the scroll position, so a collapsed section moves the mark with it
export function useCurrent(ids: string[]): string | null {
  const [current, setCurrent] = useState<string | null>(null)
  const key = ids.join(',')

  useEffect(() => {
    const sections = key.split(',')
      .map((id) => document.getElementById(id))
      .filter((el) => el !== null)
    const read = () => {
      const atEnd =
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      // A group stays current through all its subheadings, up to the next named section.
      const section = atEnd
        ? sections.at(-1)
        : sections.findLast((el) => el.getBoundingClientRect().top <= window.innerHeight / 3)
      setCurrent((section ?? sections[0])?.id ?? null)
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(document.body)
    for (const section of sections) observer.observe(section)
    window.addEventListener('resize', read)
    window.addEventListener('scroll', read, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', read)
      window.removeEventListener('scroll', read)
    }
  }, [key])

  return current
}

// a long page's sections: which the reader closed, the one they are in, and
// a jump that opens a section before scrolling to it, since a closed one
// would land on its heading with nothing under it. Nothing is closed until
// the reader closes it, and a reload opens every one again
export function useSections(items: Item[]) {
  const [closed, setClosed] = useState<string[]>([])
  const read = useCurrent(items.map((item) => item.id))
  // the section pressed stays marked until the reader scrolls by hand: a jump
  // near the end lands where the end rule would mark the last section instead
  const [jumped, setJumped] = useState<string | null>(null)
  useEffect(() => {
    if (!jumped) return
    const release = () => setJumped(null)
    const events = ['wheel', 'touchstart', 'keydown'] as const
    for (const e of events) window.addEventListener(e, release, { passive: true })
    return () => {
      for (const e of events) window.removeEventListener(e, release)
    }
  }, [jumped])
  const jump = useCallback((id: string) => {
    setClosed((was) => sectionOpened(was, id))
    setJumped(id)
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      }),
    )
  }, [])
  return {
    items,
    current: jumped ?? read,
    closed: (id: string) => closed.includes(id),
    toggle: (id: string) => setClosed((was) => sectionToggled(was, id)),
    jump,
  }
}

export type Sections = ReturnType<typeof useSections>
