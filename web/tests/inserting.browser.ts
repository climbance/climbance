import { expect, test, type Page } from './opened.ts'
import { centre, EMPTY, endOf, FIRST, holds, startOf, undo } from './pulling.ts'

const placed = (page: Page, called: string) => page.getByRole('button', { name: new RegExp(`^Function ${called}`) })
const button = (page: Page) => page.getByTitle('Place a function', { exact: true })
const hint = (page: Page) => page.locator('[data-hint]')
// the middle of the straight line from the report to the splitter
const onReport = async (page: Page) => {
  const [from, to] = [await startOf(page, 'report'), await endOf(page, 'report')]
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
}
const INSERTED = [...FIRST.filter((each) => each !== 'report > splitter.report'), 'function > splitter.report']

async function place(page: Page) {
  const at = await EMPTY(page)
  await button(page).click()
  await page.mouse.click(at.x, at.y)
  await expect(placed(page, 'function')).toBeVisible()
  await page.keyboard.press('Escape')
}
const middleOf = async (page: Page, called: string) => {
  const id = await placed(page, called).getAttribute('id')
  return centre(page, `[id="${id}"]`)
}
// carries the middle of a function to a place, held by its box, whose centre is
// above that middle by half the name
async function carry(page: Page, called: string, to: { x: number; y: number }) {
  const from = await middleOf(page, called)
  const { y } = await startOf(page, called)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y + from.y - y, { steps: 8 })
}
async function answers(page: Page) {
  await page.getByRole('button', { name: 'Send the request' }).click()
  await page.getByRole('button', { name: 'Fast-forward' }).click()
  const latest = async () => (await page.request.get(`/api/labs/${page.url().split('/').at(-1)}/requests/latest`)).json()
  await expect.poll(async () => (await latest()).state).toBe('finished')
}

test('inserts a new function by a click on a line, runs it, undoes and redoes it', async ({ lab }) => {
  const at = await onReport(lab)
  await button(lab).click()
  await lab.mouse.move(at.x, at.y)
  await expect(hint(lab)).toHaveText('Insert between report and splitter')
  await lab.mouse.click(at.x, at.y)
  await expect(lab.getByRole('textbox', { name: 'Name of the function' })).toBeFocused()
  await lab.keyboard.press('Enter')
  await expect(lab.locator('[data-worker]:visible .cm-content')).toContainText('def run(report):')
  await holds(lab, [...INSERTED, 'report > function.report'])
  await answers(lab)

  await lab.getByRole('button', { name: 'Undo insert' }).click()
  await holds(lab, FIRST)
  await expect(placed(lab, 'function')).toHaveCount(0)
  await lab.getByRole('button', { name: 'Redo insert' }).click()
  await holds(lab, [...INSERTED, 'report > function.report'])
})

test('inserts a dragged function, and one undo returns it to its place', async ({ lab }) => {
  await place(lab)
  const from = await middleOf(lab, 'function')
  await carry(lab, 'function', await onReport(lab))
  await expect(hint(lab)).toHaveText('Insert between report and splitter')
  await lab.mouse.up()
  await holds(lab, [...INSERTED, 'report > function.value'])
  await answers(lab)

  await lab.getByRole('button', { name: 'Undo insert' }).click()
  await holds(lab, FIRST)
  await expect.poll(async () => (await middleOf(lab, 'function')).y).toBeCloseTo(from.y, 0)
  await lab.getByRole('button', { name: 'Redo insert' }).click()
  await holds(lab, [...INSERTED, 'report > function.value'])
  await expect.poll(async () => (await middleOf(lab, 'function')).y).not.toBeCloseTo(from.y, 0)
})

test('changes no line on a cancelled drag, for a selection, or for a connected function', async ({ lab }) => {
  await place(lab)
  const onto = await onReport(lab)
  await carry(lab, 'function', onto)
  await expect(hint(lab)).toBeVisible()
  await lab.keyboard.press('Escape')
  await lab.mouse.up()
  await holds(lab, FIRST)

  await placed(lab, 'function').click({ modifiers: ['Shift'] })
  await placed(lab, 'ranker').click({ modifiers: ['Shift'] })
  await carry(lab, 'function', onto)
  await expect(hint(lab)).toHaveCount(0)
  await lab.mouse.up()
  await lab.getByRole('button', { name: 'Undo move' }).click()
  await lab.keyboard.press('Escape')

  await carry(lab, 'ranker', onto)
  await expect(hint(lab)).toHaveCount(0)
  await lab.mouse.up()
  await undo(lab)
  await holds(lab, FIRST)
})

test('inserts nothing into a line another device changed, and says why', async ({ lab, baseURL }) => {
  await place(lab)
  const from = await middleOf(lab, 'function')
  const id = lab.url().split('/').at(-1)
  const held = await (await lab.request.get(`/api/labs/${id}`)).json()
  const report = held.connections.find(({ input }: { input: string }) => input === 'report')
  const cut = { inputs: [{ worker: report.worker, input: 'report', old: report.source, new: null }] }
  expect(await lab.request.put(`/api/labs/${id}/connections`, { headers: { origin: baseURL! }, data: cut })).toBeOK()

  const rest = FIRST.filter((each) => each !== 'report > splitter.report')
  await carry(lab, 'function', await onReport(lab))
  await lab.mouse.up()
  await expect(lab.getByRole('alert')).toBeVisible()
  await holds(lab, rest)
  // back at its place, with nothing left to undo but its own placing
  await expect.poll(async () => (await middleOf(lab, 'function')).y).toBeCloseTo(from.y, 0)
  await expect(lab.getByRole('button', { name: 'Undo place' })).toBeVisible()
})
