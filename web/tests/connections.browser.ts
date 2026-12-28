import { expect, test, type Page } from './opened.ts'

type Point = { x: number; y: number }
type Part = { id: string; name: string }
type Lab = {
  inputs: Part[]
  workers: Part[]
  connections: { source: string; worker: string; input: string }[]
  output: string | null
}

const FIRST = ['ranker answers', 'question > ranker.question', 'report > splitter.report', 'splitter > ranker.passages']

const read = async (page: Page): Promise<Lab> => (await page.request.get(`/api/labs/${page.url().split('/').at(-1)}`)).json()

// the connections the account holds, by name
async function lines(page: Page) {
  const { inputs, workers, connections, output } = await read(page)
  const name = (id: string) => [...inputs, ...workers].find((each) => each.id === id)!.name
  return [
    ...connections.map(({ source, worker, input }) => `${name(source)} > ${name(worker)}.${input}`),
    ...(output === null ? [] : [`${name(output)} answers`]),
  ].sort()
}
const without = (...gone: string[]) => FIRST.filter((line) => !gone.includes(line))
const holds = (page: Page, expected: string[]) => expect.poll(() => lines(page)).toEqual([...expected].sort())
const undo = (page: Page) => page.keyboard.press('Control+z')

const centre = async (page: Page, css: string): Promise<Point> => {
  const { x, y, width, height } = (await page.locator(css).boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}
// where a pull starts: beside a part, or at the end of the connection to an input
const startOf = async (page: Page, name: string) => {
  const { inputs, workers } = await read(page)
  return centre(page, `[data-pulls^='{"source":"${[...inputs, ...workers].find((each) => each.name === name)!.id}","from":null']`)
}
const endOf = (page: Page, input: string) => centre(page, `[data-pulls*='"input":"${input}"']`)
// an input's name, which takes a drop as its ring does
const nameOf = async (page: Page, input: string): Promise<Point> => {
  const { x, y, width, height } = (await page.locator(`p[title="${input}"]`).last().boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}
// a place of the canvas with nothing on it
const EMPTY = async (page: Page): Promise<Point> => {
  const { x, y, width } = (await page.getByRole('region', { name: 'System' }).boundingBox())!
  return { x: x + width / 2, y: y + 12 }
}

async function pull(page: Page, from: Point, to: Point, says: string) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 6 })
  await expect(page.locator('[data-hint]')).toHaveText(says)
}

test('deletes a connection, connects it again, and undoes both', async ({ lab }) => {
  const gone = without('question > ranker.question')
  await pull(lab, await endOf(lab, 'question'), await EMPTY(lab), 'Delete the line')
  await lab.mouse.up()
  await holds(lab, gone)
  await undo(lab)
  await holds(lab, FIRST)
  await lab.keyboard.press('Control+Shift+z')
  await holds(lab, gone)
  await pull(lab, await startOf(lab, 'question'), await nameOf(lab, 'question'), 'Connect to question')
  await expect(lab.locator('[data-open]')).toHaveCount(1)
  await lab.mouse.up()
  await holds(lab, FIRST)
  await undo(lab)
  await holds(lab, gone)
})

test('connects a function let go on, by its first empty input', async ({ lab }) => {
  await pull(lab, await endOf(lab, 'question'), await EMPTY(lab), 'Delete the line')
  await lab.mouse.up()
  const ranker = (await lab.getByRole('button', { name: /^Function ranker/ }).boundingBox())!
  const body = { x: ranker.x + ranker.width / 2, y: ranker.y + ranker.height / 2 }
  await pull(lab, await startOf(lab, 'question'), body, 'Connect to question')
  await lab.mouse.up()
  await holds(lab, FIRST)
  await pull(lab, await startOf(lab, 'report'), body, 'No empty input here')
  await lab.mouse.up()
  await holds(lab, FIRST)
})

test('replaces a connection, and undoes it', async ({ lab }) => {
  await pull(lab, await startOf(lab, 'splitter'), await endOf(lab, 'question'), 'Replace the line from question')
  await lab.mouse.up()
  await holds(lab, [...without('question > ranker.question'), 'splitter > ranker.question'])
  await undo(lab)
  await holds(lab, FIRST)
})

test('moves a connection to another input, and undoes it whole', async ({ lab }) => {
  await pull(lab, await endOf(lab, 'passages'), await endOf(lab, 'question'), 'Replace the line from question')
  await lab.mouse.up()
  await holds(lab, [...without('question > ranker.question', 'splitter > ranker.passages'), 'splitter > ranker.question'])
  await undo(lab)
  await holds(lab, FIRST)
})

test('runs the system as it was connected', async ({ lab }) => {
  await pull(lab, await startOf(lab, 'splitter'), await centre(lab, '#part-answer-'), 'Replace the line from ranker')
  await lab.mouse.up()
  await lab.getByRole('button', { name: 'Send the request' }).click()
  await lab.getByRole('button', { name: 'Fast-forward' }).click()
  const latest = async () => (await lab.request.get(`/api/labs/${lab.url().split('/').at(-1)}/requests/latest`)).json()
  await expect.poll(async () => (await latest()).state).toBe('finished')
  const { output, traces, system } = await latest()
  const splitter = Object.keys(system.workers).find((id) => system.names[id] === 'splitter')
  expect(output).toEqual(traces.find(({ worker }: { worker: string }) => worker === splitter).output)
})

test('makes no loop, and changes nothing on a slip or Escape', async ({ lab }) => {
  await pull(lab, await startOf(lab, 'ranker'), await nameOf(lab, 'report'), 'This would make a loop')
  await lab.mouse.up()
  const end = await endOf(lab, 'passages')
  await pull(lab, end, { x: end.x + 20, y: end.y }, 'Leave the line as it was')
  await lab.mouse.up()
  await pull(lab, end, await EMPTY(lab), 'Delete the line')
  await lab.keyboard.press('Escape')
  await expect(lab.locator('[data-hint]')).toHaveCount(0)
  await lab.mouse.up()
  await pull(lab, await startOf(lab, 'question'), await centre(lab, '#part-answer-'), 'Only a function can give the answer')
  await lab.mouse.up()
  // nothing to undo: no change was made
  await expect(lab.getByRole('button', { name: 'Nothing to undo' })).toBeVisible()
  expect(await lines(lab)).toEqual([...FIRST].sort())
})

test('moves an input by its name, and pulls from its dot', async ({ lab }) => {
  const input = lab.getByRole('button', { name: /^Input question/ })
  const before = (await input.boundingBox())!
  await lab.mouse.move(before.x + before.width / 2, before.y + 6)
  await lab.mouse.down()
  await lab.mouse.move(before.x + before.width / 2, before.y + 66, { steps: 5 })
  await lab.mouse.up()
  const after = (await input.boundingBox())!
  expect(after.y).toBeGreaterThan(before.y + 30)
  await pull(lab, await startOf(lab, 'question'), await endOf(lab, 'question'), 'Already connected')
  await lab.mouse.up()
  expect((await input.boundingBox())!.y).toBeCloseTo(after.y, 0)
})
