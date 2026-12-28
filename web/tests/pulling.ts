import { expect, type Page } from './opened.ts'

type Point = { x: number; y: number }
type Part = { id: string; name: string }
type Lab = {
  inputs: Part[]
  workers: Part[]
  connections: { source: string; worker: string; input: string }[]
  output: string | null
}

export const FIRST = ['ranker answers', 'question > ranker.question', 'report > splitter.report', 'splitter > ranker.passages']

const read = async (page: Page): Promise<Lab> => (await page.request.get(`/api/labs/${page.url().split('/').at(-1)}`)).json()

// the connections the account holds, by name
export async function lines(page: Page) {
  const { inputs, workers, connections, output } = await read(page)
  const name = (id: string) => [...inputs, ...workers].find((each) => each.id === id)!.name
  return [
    ...connections.map(({ source, worker, input }) => `${name(source)} > ${name(worker)}.${input}`),
    ...(output === null ? [] : [`${name(output)} answers`]),
  ].sort()
}
export const without = (...gone: string[]) => FIRST.filter((line) => !gone.includes(line))
export const holds = (page: Page, expected: string[]) => expect.poll(() => lines(page)).toEqual([...expected].sort())
export const undo = (page: Page) => page.keyboard.press('Control+z')

export const centre = async (page: Page, css: string): Promise<Point> => {
  const { x, y, width, height } = (await page.locator(css).boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}
// where a pull starts: beside a part, or at the end of the connection to an input
export const startOf = async (page: Page, name: string) => {
  const { inputs, workers } = await read(page)
  return centre(page, `[data-pulls^='{"source":"${[...inputs, ...workers].find((each) => each.name === name)!.id}","from":null']`)
}
export const endOf = (page: Page, input: string) => centre(page, `[data-pulls*='"input":"${input}"']`)
// an input's name, which takes a drop as its ring does
export const nameOf = async (page: Page, input: string): Promise<Point> => {
  const { x, y, width, height } = (await page.locator(`p[title="${input}"]`).last().boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}
// a place of the canvas with nothing on it
export const EMPTY = async (page: Page): Promise<Point> => {
  const { x, y, width } = (await page.getByRole('region', { name: 'System' }).boundingBox())!
  return { x: x + width / 2, y: y + 12 }
}

export async function pull(page: Page, from: Point, to: Point, says: string) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 6 })
  await expect(page.locator('[data-hint]')).toHaveText(says)
}
