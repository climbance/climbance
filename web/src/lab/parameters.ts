import { pythonLanguage } from '@codemirror/lang-python'

type Node = ReturnType<typeof pythonLanguage.parser.parse>['topNode']
type Item = { from: number; to: number; name: string | null; starred: boolean; optional: boolean }
type Signature = { open: number; items: Item[]; commas: { from: number; to: number }[]; comments: { from: number; to: number }[] }

// one change of a text, as the editor takes it
export type Edit = { from: number; to?: number; insert?: string }

// the parameters `run` takes, or null where its first line cannot be read
export function parametersOf(code: string): string[] | null {
  const read = signatureOf(code)
  return read && read.items.flatMap(({ name, starred }) => (name === null || starred ? [] : [name]))
}

// adds a parameter after the last one without a default. Its name is numbered
// where the code uses it, which the parameter would hide, or `taken` holds it.
// With no `taken` it is as given. `at` is where it then stands. Null where the
// first line cannot be changed
export function withParameter(code: string, wanted: string, taken: string[] | null): { name: string; edits: Edit[]; at: number } | null {
  const read = signatureOf(code)
  if (!read) return null
  const used = new Set(taken && [...taken, ...namesIn(code)])
  let name = wanted
  for (let number = 2; used.has(name); number++) name = `${wanted}_${number}`

  const { open, items, commas, comments } = read
  const next = items.findIndex(({ starred, optional }) => starred || optional)
  if (items.length === 0) return { name, edits: [{ from: open, insert: name }], at: open }
  // a parameter on a line of its own is followed by another such line
  const gap = (item: Item) => /\n[ \t]*$/.exec(code.slice(open, item.from))?.[0] ?? ' '
  if (next >= 0) {
    const before = items[next]
    return { name, edits: [{ from: before.from, insert: `${name},${gap(before)}` }], at: before.from }
  }
  const last = items.at(-1)!
  const comma = commas.find(({ from }) => from >= last.to)
  const comment = commentAfter(code, comma?.to ?? last.to, comments)
  const from = comment?.to ?? comma?.to ?? last.to
  const space = gap(last)
  const lead = comment && space === ' ' ? '\n    ' : space
  const at = from + lead.length + (comma ? 0 : 1)
  if (comma) return { name, edits: [{ from, insert: `${lead}${name},` }], at }
  if (from === last.to) return { name, edits: [{ from, insert: `,${lead}${name}` }], at }
  return { name, edits: [{ from: last.to, insert: ',' }, { from, insert: `${lead}${name}` }], at }
}

// takes the parameter away with its comma, and leaves every comment
export function withoutParameter(code: string, name: string): Edit[] | null {
  const read = signatureOf(code)
  const index = read?.items.findIndex((item) => !item.starred && item.name === name) ?? -1
  if (!read || index < 0) return null
  const { items, commas, comments } = read
  const [item, next, before] = [items[index], items.at(index + 1), items[index - 1]]
  const comma = commas.find(({ from }) => from >= item.to)
  const commented = (from: number, to: number) => comments.some((each) => each.from >= from && each.to <= to)
  if (next && !commented(item.to, next.from)) return [{ from: item.from, to: next.from }]
  if (!next && before && !commented(before.to, item.from)) return [{ from: before.to, to: item.to }]
  const blank = /\s*$/.exec(code.slice(0, item.from))![0].length
  return [{ from: before ? item.from - blank : item.from, to: comma?.to ?? item.to }]
}

// each parameter that was given another name: one name stands where another
// stood, between the same neighbours
export function renamesOf(before: string[], after: string[]): Map<string, string> {
  const places = runs(after, new Set(before))
  return new Map(
    [...runs(before, new Set(after))].flatMap(([place, names]) => {
      const now = places.get(place)
      return now?.length === names.length ? names.map((name, index): [string, string] => [name, now[index]]) : []
    }),
  )
}

// the names not `shared`, in runs, each by the shared names around it
function runs(names: string[], shared: Set<string>): Map<string, string[]> {
  const found = new Map<string, string[]>()
  let [before, run]: [string, string[]] = ['', []]
  for (const name of [...names, '']) {
    if (name !== '' && !shared.has(name)) {
      run.push(name)
      continue
    }
    if (run.length > 0) found.set(`${before},${name}`, run)
    ;[before, run] = [name, []]
  }
  return found
}

function signatureOf(code: string): Signature | null {
  const text = (node: Node) => code.slice(node.from, node.to)
  const mains = childrenOf(pythonLanguage.parser.parse(code).topNode)
    .map((node) => (node.name === 'DecoratedStatement' ? node.getChild('FunctionDefinition') : node))
    .filter((node): node is Node => node?.name === 'FunctionDefinition' && text(node.getChild('VariableName') ?? node) === 'run')
  const list = mains[0]?.getChild('ParamList')
  // of two, the later one runs, which the learner may not mean
  if (mains.length !== 1 || !list || broken(mains[0], list)) return null

  const read: Signature = { open: list.from + 1, items: [], commas: [], comments: [] }
  let item: Item | null = null
  let end = list.from
  for (const node of childrenOf(list)) {
    // a `/`, which the parser gives no node. The lab passes each input by name
    if (code.slice(end, node.from).includes('/')) return null
    end = node.to
    if (node.name === '(' || node.name === ')') continue
    if (node.name === 'Comment') read.comments.push({ from: node.from, to: node.to })
    else if (node.name === ',') {
      read.commas.push({ from: node.from, to: node.to })
      item = null
    } else {
      if (!item) read.items.push((item = { from: node.from, to: node.to, name: null, starred: false, optional: false }))
      item.to = node.to
      if (node.name === '*' || node.name === '**') item.starred = true
      else if (node.name === 'AssignOp') item.optional = true
      else if (node.name === 'VariableName') item.name ??= text(node)
    }
  }
  return read
}

function broken(main: Node, list: Node): boolean {
  if (childrenOf(main).some(({ type }) => type.isError)) return true
  let found = false
  list.cursor().iterate(({ type }) => void (found ||= type.isError))
  return found || list.lastChild?.name !== ')'
}

function childrenOf(node: Node): Node[] {
  const found: Node[] = []
  for (let child = node.firstChild; child; child = child.nextSibling) found.push(child)
  return found
}

function namesIn(code: string): string[] {
  const found: string[] = []
  pythonLanguage.parser.parse(code).iterate({
    enter: ({ name, from, to }) => void (name === 'VariableName' && found.push(code.slice(from, to))),
  })
  return found
}

// on the same line, with nothing but space before it
const commentAfter = (code: string, at: number, comments: Signature['comments']) =>
  comments.find(({ from }) => from >= at && /^[ \t]*$/.test(code.slice(at, from)))
