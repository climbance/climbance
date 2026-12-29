import { expect, test, type Page } from './opened.ts'
import { EMPTY, endOf, FIRST, holds, pull, startOf } from './pulling.ts'

const name = (page: Page) => page.getByRole('textbox', { name: 'Name of the function' })
const code = (page: Page) => page.locator('[data-worker]:visible .cm-content')
const placed = (page: Page, called: string) => page.getByRole('button', { name: new RegExp(`^Function ${called}`) })
const undo = (page: Page, change: string) => page.getByRole('button', { name: `Undo ${change}` }).click()
const redo = (page: Page, change: string) => page.getByRole('button', { name: `Redo ${change}` }).click()

// the latest request, once it has ended
async function ran(page: Page) {
  await page.getByRole('button', { name: 'Send the request' }).click()
  await page.getByRole('button', { name: 'Fast-forward' }).click()
  const latest = async () => (await page.request.get(`/api/labs/${page.url().split('/').at(-1)}/requests/latest`)).json()
  await expect.poll(async () => (await latest()).state).toBe('finished')
  return latest()
}

test('places a function where a line is let go, runs it and undoes both', async ({ lab }) => {
  await pull(lab, await startOf(lab, 'splitter'), await EMPTY(lab), 'Choose what to place here')
  await lab.mouse.up()
  const item = lab.getByRole('menuitem', { name: 'Function' })
  await expect(item).toBeVisible()
  // nothing is chosen in advance
  await expect(item).not.toBeFocused()
  await item.click()

  await expect(name(lab)).toBeFocused()
  await lab.keyboard.type('shorter')
  await lab.keyboard.press('Enter')
  await expect(placed(lab, 'shorter')).toBeVisible()
  await expect(code(lab)).toContainText('def run(splitter):')
  await holds(lab, [...FIRST, 'splitter > shorter.splitter'])

  const { traces, system } = await ran(lab)
  const id = (called: string) => Object.keys(system.names).find((each) => system.names[each] === called)!
  const [given, passed] = ['splitter', 'shorter'].map((called) => traces.find(({ worker }: { worker: string }) => worker === id(called)).output)
  expect(passed).toEqual(given)

  await undo(lab, 'rename')
  await undo(lab, 'place')
  await holds(lab, FIRST)
  await expect(placed(lab, 'function')).toHaveCount(0)
  await redo(lab, 'place')
  await holds(lab, [...FIRST, 'splitter > function.splitter'])
  await redo(lab, 'rename')
  await expect(placed(lab, 'shorter')).toBeVisible()
})

test('places a function with the button, and brings its code back on redo', async ({ lab }) => {
  const at = await EMPTY(lab)
  const button = lab.getByTitle('Place a function', { exact: true })
  await button.click()
  await lab.mouse.move(at.x, at.y)
  await expect(lab.locator('[data-aim]')).toBeVisible()
  await lab.keyboard.press('Escape')
  await lab.mouse.click(at.x, at.y)
  await expect(placed(lab, 'function')).toHaveCount(0)

  await button.click()
  await lab.mouse.click(at.x, at.y)
  await expect(name(lab)).toBeFocused()
  await lab.keyboard.press('Enter')
  await expect(code(lab)).toContainText('def run(value):')
  // applied as it is placed, so it has a first version before any request
  await lab.getByRole('button', { name: 'Versions' }).click()
  await expect(lab.getByRole('menuitem')).toHaveText(['Version 1 · first'])
  await lab.keyboard.press('Escape')
  // focus returns once the menu has faded out, and would leave the editor
  await expect(lab.getByRole('button', { name: 'Versions' })).toBeFocused()
  await code(lab).click()
  await lab.keyboard.press('ControlOrMeta+End')
  await lab.keyboard.type('# mine')
  await undo(lab, 'place')
  await holds(lab, FIRST)
  await expect(lab.getByText('Choose a function or a value to open it.')).toBeVisible()
  await redo(lab, 'place')
  await placed(lab, 'function').click()
  await expect(code(lab)).toContainText('# mine')
})

test('offers one place to drop a line on an untouched function', async ({ lab }) => {
  const at = await EMPTY(lab)
  await lab.getByTitle('Place a function', { exact: true }).click()
  await lab.mouse.click(at.x, at.y)
  await expect(placed(lab, 'function')).toBeVisible()
  const start = await startOf(lab, 'splitter')
  await pull(lab, start, at, 'Connect to value')
  // the ranker's alone
  await expect(lab.locator('[data-plus]')).toHaveCount(1)
  await lab.mouse.up()
  await holds(lab, [...FIRST, 'splitter > function.value'])
  await pull(lab, await startOf(lab, 'question'), at, 'No empty input here')
  await expect(lab.locator('[data-plus]')).toHaveCount(3)
  await lab.keyboard.press('Escape')
  await lab.mouse.up()
})

test('places nothing when the menu is left, on a slip, or from an existing line', async ({ lab }) => {
  const menu = lab.getByRole('menu')
  await pull(lab, await startOf(lab, 'splitter'), await EMPTY(lab), 'Choose what to place here')
  await lab.mouse.up()
  await expect(menu).toBeVisible()
  await lab.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)

  await pull(lab, await startOf(lab, 'splitter'), await EMPTY(lab), 'Choose what to place here')
  await lab.mouse.up()
  await expect(menu).toBeVisible()
  // again: the menu hears a press outside only a moment after it opens
  await expect(async () => {
    await lab.mouse.click(5, 5)
    await expect(menu).toHaveCount(0, { timeout: 500 })
  }).toPass()

  const from = await startOf(lab, 'splitter')
  await lab.mouse.move(from.x, from.y)
  await lab.mouse.down()
  await lab.mouse.move(from.x + 16, from.y + 10, { steps: 3 })
  await lab.mouse.up()
  await expect(menu).toHaveCount(0)
  await expect(lab.getByRole('button', { name: 'Nothing to undo' })).toBeVisible()

  await pull(lab, await endOf(lab, 'passages'), await EMPTY(lab), 'Delete the line')
  await lab.mouse.up()
  await expect(menu).toHaveCount(0)
  await holds(lab, FIRST.filter((each) => each !== 'splitter > ranker.passages'))
})
