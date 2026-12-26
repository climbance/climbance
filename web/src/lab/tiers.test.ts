import { LAB_WORDS } from '@climb/core'
import { expect, it } from 'vitest'

import { marksOf, tiersOf, usesOf } from '@/lab/tiers'

const IMPORT = 'from lab import call_model\n'
const inside = (...lines: string[]) => `${IMPORT}def f(text, n):\n${lines.map((line) => `    ${line}\n`).join('')}`
const BOTH = ['small', 'large']

const TRACED: [string, string, string[]][] = [
  ['a tier in the call', inside('return call_model(text, tier="large").text'), ['large']],
  ['single quotes', inside("return call_model(text, tier='small')"), ['small']],
  ['two calls of one tier', inside('call_model(text, tier="small")', 'call_model(text, tier="small")'), ['small']],
  ['a call in an f-string', inside(`return f"{call_model(text, tier='small').text}"`), ['small']],
  ['another name', 'from lab import ModelError, call_model as ask\ndef f(t):\n    ask(t, tier="small")', ['small']],
  ['the module', 'import lab\ndef f(t):\n    lab.call_model(t, tier="large")', ['large']],
  ['the module under another name', 'import lab as l\ndef f(t):\n    l.call_model(t, tier="large")', ['large']],
  ['every name of the module', 'from lab import *\ndef f(t):\n    call_model(t, tier="large")', ['large']],
  ['an import in brackets', 'from lab import (\n    call_model,\n    ModelError,\n)\ndef f(t):\n    call_model(t, tier="small")', ['small']],
  // no call
  ['an unused import', inside('return text'), []],
  ['a comment and a text', inside('# call_model(text, tier="small")', 'return "call_model(1, tier=\'small\')"'), []],
  ['a call without an import', 'def f(t):\n    return call_model(t, tier="small")', []],
  ['another module', 'from other import call_model\ndef f(t):\n    call_model(t, tier="small")', []],
  ['the module\'s error', 'import lab\ndef f(t):\n    raise lab.ModelError()', []],
  ['a tier the lab has none of', inside('call_model(text, tier="medium")'), []],
  ['no tier', inside('call_model(text)'), []],
  // what a tier can hold
  ['an if and an else', inside('call_model(text, tier="large" if n else "small")'), BOTH],
  ['a variable', inside('size = "large"', 'call_model(text, tier=size)'), ['large']],
  ['a typed variable', inside('size: str = ("small")', 'call_model(text, tier=size)'), ['small']],
  ['a variable set twice', inside('size = "large"', 'if n:', '    size = "small"', 'call_model(text, tier=size)'), BOTH],
  ['a constant', `${IMPORT}SIZE = "small"\ndef f(t):\n    call_model(t, tier=SIZE)`, ['small']],
  ['a variable over a constant', `${IMPORT}size = "small"\ndef f(t):\n    size = "large"\n    call_model(t, tier=size)`, ['large']],
  ['a variable of another function', `${IMPORT}def _g():\n    size = "small"\ndef f(t):\n    size = "large"\n    call_model(t, tier=size)`, ['large']],
  ['a variable set in the call', inside('call_model(text, tier=(size := "small"))'), ['small']],
  ['two names for one value', inside('a = b = "small"', 'call_model(text, tier=a)'), ['small']],
  // a helper's parameter
  ['a default', `${IMPORT}def _ask(p, tier="small"):\n    return call_model(p, tier=tier)\ndef f(t):\n    return _ask(t)`, ['small']],
  ['a default and an argument', `${IMPORT}def _ask(p, tier="small"):\n    return call_model(p, tier=tier)\ndef f(t):\n    return _ask(t, "large")`, BOTH],
  ['an argument by name', `${IMPORT}def _ask(p, tier):\n    return call_model(p, tier=tier)\ndef f(t):\n    return _ask(tier="large", p=t)`, ['large']],
  ['a default of None', `${IMPORT}def _ask(p, tier=None):\n    if tier is None:\n        tier = "small"\n    return call_model(p, tier=tier)\ndef f(t):\n    return _ask(t)`, ['small']],
  ['a helper of a helper', `${IMPORT}def _ask(p, tier):\n    return call_model(p, tier=tier)\ndef _twice(p, size):\n    return _ask(_ask(p, size), size)\ndef f(t):\n    return _twice(t, "small")`, ['small']],
  ['a helper that calls itself', `${IMPORT}def _ask(p, tier):\n    call_model(p, tier=tier)\n    return _ask(p, tier)\ndef f(t):\n    return _ask(t, "small")`, ['small']],
  ['a helper inside the function', inside('def ask(p, tier):', '    return call_model(p, tier=tier)', 'return ask(text, "large")'), ['large']],
]
it.each(TRACED)('reads %s', (_, code, tiers) => expect(tiersOf(code)).toEqual(tiers))

const UNCLEAR: [string, string][] = [
  ['a helper nothing calls', `${IMPORT}def _ask(p, tier):\n    call_model(p, tier=tier)`],
  ['the function\'s own input', inside('call_model(text, tier=n)')],
  ['its own input with a default', `${IMPORT}def f(t, tier="small"):\n    call_model(t, tier=tier)`],
  ['a dictionary', inside('call_model(text, tier={"a": "small"}["a"])')],
  ['a value a function returns', inside('call_model(text, tier=pick(n))')],
  ['an f-string', inside('call_model(text, tier=f"{n}")')],
  ['an escape', inside('call_model(text, tier="\\x73mall")')],
  ['two texts in a row', inside('call_model(text, tier="sm" "all")')],
  ['unpacked options', inside('call_model(text, **n)')],
  ['an unpacked name', inside('size, other = n', 'call_model(text, tier=size)')],
  ['a loop', inside('for size in ("small", "large"):', '    call_model(text, tier=size)')],
  ['a list built of calls', inside('return [call_model(text, tier=size) for size in n]')],
  ['a match', inside('match n:', '    case size:', '        call_model(text, tier=size)')],
  ['a name after as', inside('with n as size:', '    call_model(text, tier=size)')],
  ['a name added to', inside('size = "sm"', 'size += "all"', 'call_model(text, tier=size)')],
  ['a global', `${IMPORT}size = "small"\ndef _set():\n    global size\n    size = "large"\ndef f(t):\n    _set()\n    call_model(t, tier=size)`],
  ['a name nothing defines', inside('call_model(text, tier=size)')],
  ['a method', `${IMPORT}class _A:\n    def ask(self, p, tier):\n        call_model(p, tier=tier)\ndef f(t):\n    _A().ask(t, "small")`],
  ['a helper passed on', `${IMPORT}def _ask(p, tier):\n    call_model(p, tier=tier)\ndef f(t):\n    map(_ask, t, t)`],
  ['a helper given unpacked arguments', `${IMPORT}def _ask(p, tier):\n    call_model(p, tier=tier)\ndef f(t):\n    _ask(*t)`],
  ['call_model under a variable', inside('ask = call_model', 'ask(text, tier="small")')],
  ['the module passed on', 'import lab\ndef f(t):\n    getattr(lab, "call_model")(t, tier="small")'],
]
it.each(UNCLEAR)('shows both tiers for %s, and marks nothing', (_, code) => {
  expect(tiersOf(code)).toEqual(BOTH)
  expect(marksOf(code)).toEqual([])
})

it('reads code with a syntax error as far as it goes', () => {
  expect(tiersOf(inside('x = call_model(text, tier="small"', 'return x'))).toEqual(['small'])
  expect(tiersOf(inside('x = call_model(text, tier=', 'return x'))).toEqual(expect.any(Array))
  for (let at = 0; at < 200; at++) tiersOf(inside('for a, b in n:', '  call_model(f"{a}", tier=b if n else "small")').slice(0, at))
})

const say = LAB_WORDS.marks
const MARKED: [string, string, [string, string][]][] = [
  ['a text that names no tier', inside('call_model(text, tier="medium")'), [['"medium"', say.noTier('"medium"')]]],
  ['one in a variable', inside('size = "medium"', 'call_model(text, tier=size)'), [['"medium"', say.noTier('"medium"')]]],
  ['one that two calls reach', inside('size = "medium"', 'call_model(text, tier=size)', 'call_model(text, tier=size)'), [['"medium"', say.noTier('"medium"')]]],
  ['one beside a tier', inside('call_model(text, tier="small" if n else "medium")'), [['"medium"', say.noTier('"medium"')]]],
  ['no tier', inside('call_model(text)'), [['call_model', say.missing]]],
  ['a tier still to write', inside('call_model(text, tier=)'), [['call_model', say.missing]]],
  ['no tier through the module', 'import lab\ndef f(t):\n    lab.call_model(t)', [['lab.call_model', say.missing]]],
  ['a tier by its place', inside('call_model(text, "small")'), [['"small"', say.byName('"small"')]]],
  ['None', inside('call_model(text, tier=None)'), [['None', say.noTier('None')]]],
  ['a number', inside('size = 3', 'call_model(text, tier=size)'), [['3', say.noTier('3')]]],
  ['a missing import', 'def f(t):\n    call_model(t, tier="small")', [['call_model', say.noImport('from lab import call_model')]]],
  ['a missing import of the module', 'def f(t):\n    lab.call_model(t, tier="small")', [['lab', say.noImport('import lab')]]],
  ['a bad call beside a good one', inside('call_model(text, tier="small")', 'call_model(text)'), [['call_model', say.missing]]],
]
it.each(MARKED)('marks %s', (_, code, marks) =>
  expect(marksOf(code).map(({ from, to, says }) => [code.slice(from, to), says])).toEqual(marks),
)

it('marks no name the code defines, and no default a helper replaces', () => {
  for (const code of [
    'def call_model(p, tier): ...\ndef f(t):\n    call_model(t, tier="medium")',
    'from other import *\ndef f(t):\n    call_model(t)',
    ...TRACED.filter(([name]) => name === 'a default of None').map(([, each]) => each),
  ])
    expect(marksOf(code)).toEqual([])
})

// the rule the page rests on. The examples named here use no `call_model` of the lab
it.each([...TRACED, ...UNCLEAR, ...MARKED].map(([name, code]) => [name, code]))('gives each call a tier or a mark: %s', (name, code) => {
  const uses = usesOf(code)
  for (const { tiers, marks } of uses) expect(tiers.size + marks.length).toBeGreaterThan(0)
  if (/^(an unused import|a comment and a text|another module|the module's error)$/.test(name)) expect(uses).toEqual([])
  else expect(uses.length).toBeGreaterThan(0)
})
