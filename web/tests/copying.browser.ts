import { expect, test, type Page } from './opened.ts'
import { EMPTY, endOf, FIRST, holds, startOf } from './pulling.ts'

const placed = (page: Page, called: string) => page.getByRole('button', { name: new RegExp(`^Function ${called}(,|$)`) })
const code = (page: Page) => page.locator('[data-worker]:visible .cm-content')
const ghosts = (page: Page) => page.locator('[data-copies]')
const COPY = 'ControlOrMeta+d'
const labOf = async (page: Page) => (await page.request.get(`/api/labs/${page.url().split('/').at(-1)}`)).json()
const nothing = (page: Page) => expect(page.getByRole('button', { name: 'Nothing to undo' })).toBeVisible()

test('copies the splitter, and a change of the copy leaves the original', async ({ lab }) => {
  await placed(lab, 'splitter').click()
  const original = await code(lab).textContent()
  await code(lab).click()
  await lab.keyboard.press('ControlOrMeta+End')
  await lab.keyboard.type('# typed')
  // the focus goes to the panel's heading
  await placed(lab, 'splitter').click()
  await lab.keyboard.press(COPY)
  await expect(ghosts(lab)).toHaveAttribute('data-copies', '1')
  const at = await EMPTY(lab)
  await lab.mouse.click(at.x, at.y)

  // the copy opens with its name selected
  await expect(lab.getByRole('textbox', { name: 'Name of the function' })).toBeFocused()
  await expect(lab.getByRole('textbox', { name: 'Name of the function' })).toHaveValue('splitter_2')
  await lab.keyboard.type('shorter')
  await lab.keyboard.press('Enter')
  await expect(placed(lab, 'shorter')).toBeVisible()
  await expect(code(lab)).toContainText('# typed')
  await holds(lab, FIRST)
  await code(lab).click()
  await lab.keyboard.press('ControlOrMeta+a')
  await lab.keyboard.type('def run(): return 1')
  await lab.getByRole('button', { name: 'Apply' }).click()
  await expect.poll(async () => (await labOf(lab)).workers.find(({ name }: { name: string }) => name === 'shorter').worker_revision).toBe(2)
  await placed(lab, 'splitter').click()
  await expect(code(lab)).toHaveText(`${original}# typed`)

  await lab.getByRole('button', { name: 'Undo rename' }).click()
  await lab.getByRole('button', { name: 'Undo copy' }).click()
  await expect(placed(lab, 'splitter_2')).toHaveCount(0)
  await lab.getByRole('button', { name: 'Redo copy' }).click()
  await expect(placed(lab, 'splitter_2')).toBeVisible()
})

test('copies two connected functions with their line, undoes and redoes them', async ({ lab }) => {
  for (const each of ['splitter', 'ranker']) await placed(lab, each).click({ modifiers: ['Shift'] })
  await lab.keyboard.press(COPY)
  const at = await EMPTY(lab)
  await lab.mouse.move(at.x, at.y)
  await expect(ghosts(lab)).toHaveAttribute('data-copies', '2')
  await lab.mouse.click(at.x, at.y)
  const both = [...FIRST, 'splitter_2 > ranker_2.passages']
  await holds(lab, both)
  // the copies are the selection, in the arrangement of the originals
  for (const each of ['splitter_2', 'ranker_2']) await expect(placed(lab, each)).toHaveAttribute('data-selected', 'true')
  await expect(placed(lab, 'splitter')).not.toHaveAttribute('data-selected')
  const { workers, places } = await labOf(lab)
  const [a, b, a2, b2] = ['splitter', 'ranker', 'splitter_2', 'ranker_2'].map((name) => places.parts[workers.find((each: { name: string }) => each.name === name).id])
  expect([b2.x - a2.x, b2.y - a2.y]).toEqual([b.x - a.x, b.y - a.y])

  await lab.keyboard.press('Control+z')
  await holds(lab, FIRST)
  await expect(placed(lab, 'ranker_2')).toHaveCount(0)
  await lab.keyboard.press('Control+Shift+z')
  await holds(lab, both)
})

test('copies nothing on Escape, from the editor, or of an input', async ({ lab }) => {
  const at = await EMPTY(lab)
  await placed(lab, 'splitter').click()
  await lab.keyboard.press(COPY)
  await lab.mouse.move(at.x, at.y)
  await expect(ghosts(lab)).toBeVisible()
  await lab.keyboard.press('Escape')
  await expect(ghosts(lab)).toHaveCount(0)

  await code(lab).click()
  await lab.keyboard.press(COPY)
  await lab.mouse.move(at.x, at.y)
  await expect(ghosts(lab)).toHaveCount(0)

  await lab.getByRole('button', { name: /^Input report/ }).click({ position: { x: 8, y: 5 } })
  await lab.keyboard.press(COPY)
  await expect(lab.getByText("The lab's inputs and the Answer cannot be copied.").filter({ visible: true })).toBeVisible()
  await expect(ghosts(lab)).toHaveCount(0)
  await nothing(lab)
})

test('says why where the original was removed on another device', async ({ lab, baseURL }) => {
  await placed(lab, 'splitter').click()
  await lab.keyboard.press(COPY)
  const [id, { workers }] = [lab.url().split('/').at(-1), await labOf(lab)]
  const gone = workers.find(({ name }: { name: string }) => name === 'splitter').id
  expect(await lab.request.post(`/api/labs/${id}/workers/remove`, { headers: { origin: baseURL! }, data: { workers: [gone] } })).toBeOK()
  const at = await EMPTY(lab)
  await lab.mouse.click(at.x, at.y)
  await expect(lab.getByText('A function to copy was removed on another device.').filter({ visible: true })).toBeVisible()
  await expect(placed(lab, 'splitter')).toHaveCount(0)
  await expect(placed(lab, 'splitter_2')).toHaveCount(0)
  await nothing(lab)
})

test('copies nothing while the draft cannot be saved', async ({ lab }) => {
  await lab.route(/\/workers\/[^/]+$/, (route) => (route.request().method() === 'PUT' ? route.abort() : route.continue()))
  await placed(lab, 'splitter').click()
  await code(lab).click()
  await lab.keyboard.press('ControlOrMeta+End')
  await lab.keyboard.type('# typed')
  await placed(lab, 'splitter').click()
  await lab.keyboard.press(COPY)
  const at = await EMPTY(lab)
  await lab.mouse.click(at.x, at.y)
  await expect(lab.getByRole('alert')).toBeVisible()
  expect((await labOf(lab)).workers).toHaveLength(2)
  await nothing(lab)
})

test('keeps the key from the browser on the canvas, and leaves it to the editor', async ({ lab }) => {
  // whether the page took the key, read after every other listener
  await lab.evaluate("window.addEventListener('keydown', (event) => event.key === 'd' && setTimeout(() => (document.title = String(event.defaultPrevented))))")
  // nothing is selected, so there is nothing to copy
  await lab.getByRole('region', { name: 'System' }).focus()
  await lab.keyboard.press(COPY)
  await expect(lab).toHaveTitle('true')
  await placed(lab, 'splitter').click()
  await code(lab).click()
  await lab.keyboard.press(COPY)
  await expect(lab).toHaveTitle('false')
  await nothing(lab)
})

test('inserts a copy into a line, and several are only placed', async ({ lab }) => {
  const [from, to] = [await startOf(lab, 'report'), await endOf(lab, 'report')]
  const at = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  await placed(lab, 'splitter').click()
  await lab.keyboard.press(COPY)
  await lab.mouse.move(at.x, at.y)
  await expect(lab.locator('[data-hint]')).toHaveText('Insert between report and splitter')
  await lab.mouse.click(at.x, at.y)
  const inserted = [...FIRST.filter((each) => each !== 'report > splitter.report'), 'report > splitter_2.report', 'splitter_2 > splitter.report']
  await holds(lab, inserted)
  await lab.keyboard.press('Escape')
  await lab.getByRole('button', { name: 'Undo copy' }).click()
  await holds(lab, FIRST)
  await lab.getByRole('button', { name: 'Redo copy' }).click()
  await holds(lab, inserted)
  await lab.getByRole('button', { name: 'Undo copy' }).click()
  await holds(lab, FIRST)

  for (const each of ['splitter', 'ranker']) await placed(lab, each).click({ modifiers: ['Shift'] })
  await lab.keyboard.press(COPY)
  await lab.mouse.move(at.x, at.y)
  await expect(ghosts(lab)).toHaveAttribute('data-copies', '2')
  await expect(lab.locator('[data-hint]')).toHaveCount(0)
  await lab.keyboard.press('Escape')
})
