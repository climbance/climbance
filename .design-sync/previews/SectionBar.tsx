import { useState } from 'react'

import { SectionBar } from 'climbance'

const CARD = [
  { id: 'brief', label: 'The brief' },
  { id: 'templates', label: 'The templates' },
  { id: 'ladder', label: 'The ladder' },
]

const MODULE = [
  { id: 'overview', label: 'Overview' },
  { id: 'core', label: 'Core topics' },
  { id: 'optional', label: 'Optional topics' },
  { id: 'lessons', label: 'Lessons' },
  { id: 'certifications', label: 'Certifications' },
]

export const CardPage = () => {
  const [current, setCurrent] = useState<string | null>('brief')
  return <SectionBar items={CARD} current={current} onJump={setCurrent} />
}

export const LaterSectionMarked = () => {
  const [current, setCurrent] = useState<string | null>('lessons')
  return <SectionBar items={MODULE} current={current} onJump={setCurrent} />
}
