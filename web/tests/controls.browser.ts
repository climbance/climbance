import { expect, test, type Page } from './opened.ts'
import { EMPTY, FIRST, holds, without } from './pulling.ts'

// what a mouse does on the canvas, done by a finger and by the keyboard alone

const placed = (page: Page, called: string) => page.getByRole('button', { name: new RegExp(`^Function ${called}(,|$)`) })
const field = (page: Page) => page.getByRole('textbox', { name: 'Name of the function' })
const picker = (page: Page, says: string) => page.getByRole('button', { name: new RegExp(`^${says}`) })
const choice = (page: Page, name: string) => page.getByRole('menuitemradio', { name, exact: true })
const system = (page: Page) => page.getByRole('region', { name: 'System' })
const SECOND = [...without('ranker answers'), 'shorter answers', 'splitter > shorter.value']

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  const turn = (page: Page, tab: string) => page.getByRole('tab', { name: tab }).tap()

  test('places, connects, copies and removes a function', async ({ lab }) => {
    await lab.getByTitle('Place a function', { exact: true }).tap()
    const at = await EMPTY(lab)
    await lab.touchscreen.tap(at.x, at.y + 20)
    await field(lab).fill('shorter')
    await field(lab).press('Enter')
    await picker(lab, 'value receives from nothing').tap()
    await choice(lab, 'splitter').tap()
    await expect(picker(lab, 'value receives from splitter')).toBeVisible()
    await turn(lab, 'System')
    await lab.getByRole('button', { name: 'Fit' }).tap()
    await lab.getByRole('button', { name: /^Answer/ }).tap({ position: { x: 10, y: 3 } })
    await picker(lab, 'Answer receives from ranker').tap()
    // a lab's input gives no answer
    await expect(choice(lab, 'report')).toHaveCount(0)
    await choice(lab, 'shorter').tap()
    await holds(lab, SECOND)

    await turn(lab, 'System')
    await placed(lab, 'shorter').tap({ position: { x: 10, y: 3 } })
    await lab.getByRole('button', { name: 'Copy shorter' }).tap()
    await expect(field(lab)).toHaveValue('shorter_2')
    await field(lab).press('Enter')
    await lab.getByRole('button', { name: 'Remove shorter_2' }).tap()
    // back on the canvas, where the undo is
    await expect(system(lab)).toBeVisible()
    await expect(placed(lab, 'shorter_2')).toHaveCount(0)
    await lab.getByRole('button', { name: 'Undo remove' }).tap()
    await expect(placed(lab, 'shorter_2')).toBeVisible()
    await holds(lab, SECOND)
  })

  test('says in the panel why a change was refused', async ({ lab, baseURL }) => {
    await placed(lab, 'splitter').tap()
    const id = lab.url().split('/').at(-1)
    const { connections } = await (await lab.request.get(`/api/labs/${id}`)).json()
    const report = connections.find(({ input }: { input: string }) => input === 'report')
    const cut = { inputs: [{ worker: report.worker, input: 'report', old: report.source, new: null }] }
    expect(await lab.request.put(`/api/labs/${id}/connections`, { headers: { origin: baseURL! }, data: cut })).toBeOK()
    await picker(lab, 'report receives from report').tap()
    await choice(lab, 'question').tap()
    await expect(lab.getByText(/^Another device changed this connection/).filter({ visible: true })).toHaveCount(1)
    await expect(picker(lab, 'report receives from nothing')).toBeVisible()
  })
})

test.describe('with the keyboard alone', () => {
  // chooses in the menu of a picker, which takes the focus back
  async function choose(page: Page, says: string, name: string, now: string) {
    await picker(page, says).focus()
    await page.keyboard.press('Enter')
    await expect(choice(page, 'None')).toBeVisible()
    await page.keyboard.type(name)
    await expect(choice(page, name)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(picker(page, now)).toBeFocused()
  }

  test('places, connects, copies and removes a function', async ({ lab }) => {
    await lab.getByTitle('Place a function', { exact: true }).focus()
    await lab.keyboard.press('Enter')
    await expect(field(lab)).toBeFocused()
    await lab.keyboard.type('shorter')
    await lab.keyboard.press('Enter')
    await choose(lab, 'value receives from nothing', 'splitter', 'value receives from splitter')
    await lab.keyboard.press('Escape')
    await expect(placed(lab, 'shorter')).toBeFocused()
    await lab.getByRole('button', { name: /^Answer/ }).focus()
    await lab.keyboard.press('Enter')
    await choose(lab, 'Answer receives from ranker', 'shorter', 'Answer receives from shorter')
    await holds(lab, SECOND)

    // the pointer was never over the canvas, so the copies have no place to wait for
    await placed(lab, 'splitter').focus()
    await lab.keyboard.press('Shift+Enter')
    await placed(lab, 'shorter').focus()
    await lab.keyboard.press('Shift+Enter')
    await lab.keyboard.press('ControlOrMeta+d')
    await holds(lab, [...SECOND, 'splitter_2 > shorter_2.value'])
    await expect(placed(lab, 'shorter_2')).toHaveAttribute('data-selected', 'true')
    await lab.keyboard.press('Delete')
    await holds(lab, SECOND)
    await expect(system(lab)).toBeFocused()
  })

  test('deletes a line, also at an input the code lost, and undoes it', async ({ lab }) => {
    await placed(lab, 'ranker').focus()
    await lab.keyboard.press('Enter')
    await choose(lab, 'passages receives from splitter', 'None', 'passages receives from nothing')
    await holds(lab, without('splitter > ranker.passages'))
    await lab.getByRole('button', { name: 'Undo delete' }).press('Enter')
    await holds(lab, FIRST)

    await lab.locator('[data-worker]:visible .cm-content').focus()
    await lab.keyboard.press('ControlOrMeta+a')
    await lab.keyboard.type('def run(passages): return passages')
    await lab.keyboard.press('ControlOrMeta+Enter')
    const lost = 'question receives from question, the code has no input question'
    await picker(lab, lost).focus()
    await lab.keyboard.press('Enter')
    await expect(lab.getByRole('menuitemradio')).toHaveText(['None', 'question'])
    await lab.keyboard.type('None')
    await lab.keyboard.press('Enter')
    await holds(lab, without('question > ranker.question'))
    await expect(picker(lab, 'question receives')).toHaveCount(0)
    // not lost with the input
    await expect(lab.getByRole('heading', { name: 'Function ranker' })).toBeFocused()
  })
})

test('a copy from the panel covers no part', async ({ lab }) => {
  await placed(lab, 'ranker').click()
  await placed(lab, 'splitter').click()
  await lab.getByRole('button', { name: 'Copy splitter' }).click()
  await lab.getByRole('button', { name: 'Fit' }).click()
  const box = async (called: string) => (await placed(lab, called).boundingBox())!
  await expect(placed(lab, 'splitter_2')).toBeVisible()
  const [copy, others] = [await box('splitter_2'), [await box('splitter'), await box('ranker')]]
  for (const { x, y, width, height } of others)
    expect(copy.x >= x + width || x >= copy.x + copy.width || copy.y >= y + height || y >= copy.y + copy.height).toBe(true)
})
