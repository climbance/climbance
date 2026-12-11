import { describe, expect, it } from 'vitest'

import { loadSnapshot } from '@climb/core'

import { studyPath, filteredScope } from '@/knowledge/filtered'

const catalog = loadSnapshot({
  format: 6,
  courses: [
    {
      slug: 'python',
      definition: {
        title: 'Python',
        pass_ratio: 1,
        kinds: ['concept', 'output'],
        topic: [{ slug: 'core', optional: false, title: 'Core', subs: ['names', 'types'] }],
      },
      questions: [],
    },
  ],
} as never)

const read = (url: string) => filteredScope(new URL(url, 'http://x').searchParams, catalog.courses[0])

describe("a filtered queue's URL", () => {
  it('carries the study filters, and reads them back', () => {
    const scope = {
      course: 'python',
      topic: 'core',
      sub: 'names',
      kind: 'output',
      due: true,
    }
    expect(read(studyPath(scope))).toEqual(scope)
  })

  it('uses the module path for the whole module', () => {
    expect(studyPath({ course: 'py' })).toBe('/knowledge/python/study')
    expect(studyPath({ course: 'python' })).toBe('/knowledge/~python/study')
  })

  it('keeps the module where the topic is gone', () => {
    expect(read('/knowledge/python/study?topic=gone&sub=names')).toMatchObject(
      {
        course: 'python',
        topic: null,
        sub: null,
      },
    )
  })

  it('keeps the topic where the subtopic is gone', () => {
    expect(read('/knowledge/python/study?topic=core&sub=gone')).toMatchObject({
      topic: 'core',
      sub: null,
    })
  })

  it('ignores old level parameters and unknown kinds', () => {
    expect(read('/knowledge/python/study?level=9&kind=debug')).toMatchObject({
      kind: null,
    })
  })

})
