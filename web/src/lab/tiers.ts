import { pythonLanguage } from '@codemirror/lang-python'

import type { ModelCall } from '@/api/client'

export type Tier = ModelCall['tier']
type Node = ReturnType<typeof pythonLanguage.parser.parse>['topNode']

const TIERS: readonly Tier[] = ['small', 'large']
const SCOPES = new Set(['Script', 'FunctionDefinition', 'LambdaExpression', 'ClassDefinition'])
const NO_TEXT = new Set(['None', 'Number', 'Boolean'])

// the model tiers a function's code can call, small first. It can name one the
// code never reaches, and hides none: `web-app/pages/lab/model-calls.md`
export function tiersOf(code: string): Tier[] {
  const found = new Tracer(code).found()
  return TIERS.filter((tier) => found.has(tier))
}

// what a name can hold: a value, a parameter, or null for what is not followed
type Held = { value: Node } | { of: Node; at: number; name: string; fallback: Node | null } | null

class Tracer {
  private readonly tiers = new Set<Tier>()
  private readonly names: Node[] = []
  // what each scope gives its names, by where the scope starts
  private readonly held = new Map<string, Map<string, Held[]>>()
  // the names `call_model` and the module `lab` go by
  private readonly calls = new Set<string>()
  private readonly modules = new Set<string>()
  private readonly seen = new Set<number>()

  private readonly code: string

  constructor(code: string) {
    this.code = code
    pythonLanguage.parser.parse(code).iterate({ enter: ({ node }) => this.read(node) })
  }

  found(): Set<Tier> {
    for (const name of this.names) {
      if (name.parent?.name === 'ImportStatement' || isKeyword(name)) continue
      if (this.calls.has(this.text(name))) this.used(name)
      if (!this.modules.has(this.text(name))) continue
      const member = name.parent?.name === 'MemberExpression' ? name.parent : null
      const property = member?.getChild('PropertyName')
      if (!member || !property) this.any()
      else if (this.text(property) === 'call_model') this.used(member)
    }
    return this.tiers
  }

  private text = (node: Node) => this.code.slice(node.from, node.to)
  private any = () => TIERS.forEach((tier) => this.tiers.add(tier))

  // one use of `call_model`: a call, or a value that anything can call later
  private used(node: Node) {
    const args = argsOf(node)
    if (!args) return this.any()
    for (const arg of args) {
      if (arg[0].name === '**') this.any()
      else if (isKeyword(arg[0]) && this.text(arg[0]) === 'tier') this.follow(arg.slice(2))
    }
  }

  // the value an expression's nodes make: one node, or a form not followed
  private follow(nodes: Node[]) {
    if (nodes.length === 1) this.trace(nodes[0])
    else if (nodes.length > 1) this.any()
  }

  private trace(node: Node): void {
    const parts = childrenOf(node)
    if (node.name === 'String') this.literal(this.text(node))
    else if (NO_TEXT.has(node.name) || node.type.isError) return
    else if (node.name === 'ParenthesizedExpression') this.follow(parts.slice(1, -1))
    else if (node.name === 'NamedExpression') this.follow(parts.slice(-1))
    else if (node.name === 'ConditionalExpression') {
      this.trace(parts[0])
      this.trace(parts.at(-1)!)
    } else if (node.name === 'VariableName') this.name(node)
    // in an unclosed call, the parser joins a text to the line after it
    else if (node.name === 'ContinuedString' && parts.some((part) => !/["']$/.test(this.text(part)))) this.trace(parts[0])
    else this.any()
  }

  private literal(text: string) {
    const [, quote, held] = /^[ru]?("""|'''|"|')([^]*)$/i.exec(text) ?? []
    // an escape can spell a tier
    if (held?.includes('\\')) return this.any()
    const tier = TIERS.find((each) => held === each + quote)
    if (tier) this.tiers.add(tier)
  }

  private name(node: Node) {
    // a helper that calls itself leads back here
    if (this.seen.has(node.from)) return
    this.seen.add(node.from)
    const name = this.text(node)
    for (let scope: Node | null = scopeOf(node), first = true; scope; scope = scopeOf(scope), first = false) {
      // a method does not see its class's names
      if (scope.name === 'ClassDefinition' && !first) continue
      const held = this.held.get(keyOf(scope))?.get(name)
      if (!held) continue
      for (const each of held) {
        if (!each) this.any()
        else if ('value' in each) this.trace(each.value)
        else this.parameter(each)
      }
      return
    }
    this.any()
  }

  private parameter({ of, at, name, fallback }: Extract<Held, { of: Node }>) {
    const defined = of.getChild('VariableName')
    const outer = scopeOf(of)
    const called = defined ? this.text(defined) : ''
    // called by the lab, through an object or a decorator, or as a value
    if (
      !defined || outer?.name === 'ClassDefinition' || of.parent?.name === 'DecoratedStatement' ||
      (outer?.name === 'Script' && !called.startsWith('_'))
    )
      return this.any()
    if (fallback) this.trace(fallback)
    for (const use of this.names) {
      if (this.text(use) !== called || use.from === defined.from || isKeyword(use)) continue
      const args = argsOf(use)
      if (!args) return this.any()
      const keyword = args.find(([first]) => isKeyword(first) && this.text(first) === name)
      const positional = args.filter(([first]) => !isKeyword(first))
      if (args.some(([first]) => first.name === '*' || first.name === '**')) this.any()
      else if (keyword) this.follow(keyword.slice(2))
      else if (positional[at]) this.follow(positional[at])
    }
  }

  // everything that gives a name a value
  private read(node: Node) {
    const parts = childrenOf(node)
    if (node.name === 'VariableName') this.names.push(node)
    else if (node.name === 'ImportStatement') this.imported(node, parts)
    else if (node.name === 'AssignStatement') {
      const sides = split(parts, 'AssignOp')
      const value = sides.length > 1 ? sides.pop()! : []
      for (const side of sides) {
        const [target, ...rest] = side.filter(({ name }) => name !== 'TypeDef')
        if (target?.name === 'VariableName' && rest.length === 0) {
          // an annotation alone gives no value
          if (value.length > 0) this.hold(target, value.length === 1 ? { value: value[0] } : null)
        } else side.forEach((each) => this.unknown(each))
      }
    } else if (node.name === 'NamedExpression') this.hold(parts[0], { value: parts.at(-1)! })
    else if (node.name === 'UpdateStatement' || node.name === 'CapturePattern' || node.name === 'AsPattern') this.unknown(node)
    else if (node.name === 'ScopeStatement') {
      // `global` and `nonlocal` join a name of two scopes
      for (const name of node.getChildren('VariableName'))
        for (let scope = scopeOf(node); scope; scope = scopeOf(scope)) this.hold(name, null, scope)
    } else if (node.name === 'FunctionDefinition' || node.name === 'ClassDefinition') {
      const name = node.getChild('VariableName')
      if (name) this.hold(name, null, scopeOf(node))
    } else if (node.name === 'ParamList') this.parameters(node, parts)
    // a loop's names stand between `for` and `in`, and others after `as`
    let binds = false
    for (const part of parts) {
      if (part.name === 'for' || part.name === 'as') binds = true
      else if (part.name === 'in' || part.name === ',' || part.name === 'Body') binds &&= part.name === ','
      else if (binds) this.unknown(part)
    }
  }

  private parameters(node: Node, parts: Node[]) {
    const of = node.parent!
    split(parts.filter(({ name }) => name !== '(' && name !== ')'), ',')
      .filter((each) => each[0] && each[0].name !== '/')
      .forEach((each, at) => {
        const [first] = each
        if (first.name !== 'VariableName') return each.forEach((part) => this.unknown(part, of))
        const equals = each.findIndex(({ name }) => name === 'AssignOp')
        const fallback = equals < 0 ? null : (each[equals + 1] ?? null)
        this.hold(first, { of, at, name: this.text(first), fallback }, of)
      })
  }

  private imported(node: Node, parts: Node[]) {
    const from = parts[0]?.name === 'from'
    const start = parts.findIndex(({ name }) => name === 'import') + 1
    const module = from ? this.code.slice(parts[0].to, parts[start - 1]?.from).trim() : ''
    for (const each of split(parts.slice(start).filter(({ name }) => name !== '(' && name !== ')'), ',')) {
      if (!each[0]) continue
      const [name, as] = [this.text(each[0]), each.at(-1)!]
      if (from && module === 'lab' && name === '*') this.calls.add('call_model')
      if (from && module === 'lab' && name === 'call_model') this.calls.add(this.text(as))
      if (!from && name === 'lab') this.modules.add(this.text(as))
      if (as.name === 'VariableName') this.hold(as, null, scopeOf(node))
    }
  }

  private hold(name: Node, what: Held, scope = scopeOf(name)) {
    const key = keyOf(scope!)
    const names = this.held.get(key) ?? new Map<string, Held[]>()
    this.held.set(key, names)
    names.set(this.text(name), [...(names.get(this.text(name)) ?? []), what])
  }

  // each name in a target that unpacks. `x.y` and `x[0]` give no name a value
  private unknown(node: Node, scope = scopeOf(node)) {
    if (node.name === 'VariableName') this.hold(node, null, scope)
    else if (node.name !== 'MemberExpression' && node.name !== 'CallExpression')
      childrenOf(node).forEach((each) => this.unknown(each, scope))
  }
}

const keyOf = (scope: Node) => `${scope.name} ${scope.from}`

function scopeOf(node: Node): Node | null {
  let up = node.parent
  while (up && !SCOPES.has(up.name)) up = up.parent
  return up
}

function childrenOf(node: Node): Node[] {
  const found: Node[] = []
  for (let each = node.firstChild; each; each = each.nextSibling) if (each.name !== 'Comment') found.push(each)
  return found
}

function split(nodes: Node[], by: string): Node[][] {
  const found: Node[][] = [[]]
  for (const node of nodes) {
    if (node.name === by) found.push([])
    else found.at(-1)!.push(node)
  }
  return found
}

// the arguments of the call `node` is the function of, or null where it is none
function argsOf(node: Node): Node[][] | null {
  const call = node.parent
  if (call?.name !== 'CallExpression' || call.firstChild?.from !== node.from) return null
  const list = call.getChild('ArgList')
  if (!list) return []
  const parts = childrenOf(list).filter(({ name, type }) => name !== '(' && name !== ')' && !type.isError)
  // an unclosed call takes in the lines after it, past the last value
  return split(parts, ',').filter((each) => each.length > 0).map((each) => (isKeyword(each[0]) ? each.slice(0, 3) : each))
}

const isKeyword = (node: Node) => node.parent?.name === 'ArgList' && node.nextSibling?.name === 'AssignOp'
