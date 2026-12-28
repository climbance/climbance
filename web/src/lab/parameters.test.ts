import { expect, it } from 'vitest'

import { parametersOf, renamesOf, withoutParameter, withParameter, type Edit } from '@/lab/parameters'

const edited = (code: string, edits: Edit[]) =>
  edits.toReversed().reduce((text, { from, to = from, insert = '' }) => text.slice(0, from) + insert + text.slice(to), code)
const BODY = ':\n    return 1\n'

it.each([
  ['()', '(new)'],
  ['(a)', '(a, new)'],
  ['(a,)', '(a, new,)'],
  ['(a: list[str], b: str = "x, y")', '(a: list[str], new, b: str = "x, y")'],
  ['(a, *, k)', '(a, new, *, k)'],
  ['(question, **tools)', '(question, new, **tools)'],
  ['(a) -> dict[str, int]', '(a, new) -> dict[str, int]'],
  ['(\n    a,  # why a\n    b=2,  # why b\n)', '(\n    a,  # why a\n    new,\n    b=2,  # why b\n)'],
  ['(\n    a,\n    b,  # why b\n)', '(\n    a,\n    b,  # why b\n    new,\n)'],
  ['(\n    a  # why a\n)', '(\n    a,  # why a\n    new\n)'],
])('adds a parameter to %s, and takes it away again', (before, after) => {
  const code = `import json\n\ndef run${before}${BODY}`
  const added = withParameter(code, 'new', [])!
  const now = edited(code, added.edits)
  expect(now).toBe(`import json\n\ndef run${after}${BODY}`)
  expect(now.slice(added.at, added.at + 3)).toBe('new')
  const back = edited(now, withoutParameter(now, 'new')!)
  // a comma added before a comment stays, and is valid
  expect(back).toBe(before.includes('a  # why a') ? code.replace('a  #', 'a,  #') : code)
})

it('numbers a name the code uses or a connection holds', () => {
  const code = `def splitter(text):\n    return text\n\ndef run(a)${BODY}`
  expect(withParameter(code, 'splitter', [])!.name).toBe('splitter_2')
  expect(withParameter(code, 'splitter', ['splitter_2'])!.name).toBe('splitter_3')
})

it.each([
  ['an open bracket', 'def run(a\n    return 1\n'],
  ['a broken parameter', `def run(a, b=)${BODY}`],
  ['no run', `def other(a)${BODY}`],
  ['two of them', `def run(a)${BODY}def run(b)${BODY}`],
  ['one by position alone', `def run(a, /)${BODY}`],
])('leaves code with %s alone', (_, code) => {
  expect([withParameter(code, 'new', []), parametersOf(code)]).toEqual([null, null])
})

it('reads the first line while the body is half typed', () => {
  expect(parametersOf('def run(a, *rest, b=1, **tools):\n    return a[\n')).toEqual(['a', 'b'])
})

it.each<[string, string[], string[], [string, string][]]>([
  ['one name for another', ['passages', 'question'], ['texts', 'question'], [['passages', 'texts']]],
  ['two in their places', ['a', 'b'], ['x', 'y'], [['a', 'x'], ['b', 'y']]],
  ['a swap', ['a', 'b'], ['b', 'a'], []],
  ['one added', ['a'], ['new', 'a'], []],
  ['one removed', ['a', 'b'], ['b'], []],
  ['one renamed and one added beside it', ['a', 'q'], ['x', 'y', 'q'], []],
  ['one removed, and one added elsewhere', ['a', 'q'], ['q', 'x'], []],
])('reads %s', (_, before, after, renamed) => {
  expect([...renamesOf(before, after)]).toEqual(renamed)
})
