import { expect, test, type Page } from './opened.ts'
import { endOf, holds, FIRST, pull, startOf } from './pulling.ts'

const editor = (page: Page) => page.locator('[data-worker]:visible .cm-content')
const first = (page: Page) => page.locator('[data-worker]:visible .cm-line', { hasText: 'def run' })
const line = (added?: string) => `def run(passages: list[str], question: str${added ? `, ${added}` : ''}) -> str:`
const waiting = (page: Page) => page.locator('[data-waiting]')

// drops a line from the report on the ranker's +
async function add(page: Page) {
  await pull(page, await startOf(page, 'report'), await below(page), 'Add an input called report')
  await page.mouse.up()
  await expect(first(page)).toHaveText(line('report'))
}
// the ranker's + stands one step below its last input
async function below(page: Page) {
  const [passages, question] = [await endOf(page, 'passages'), await endOf(page, 'question')]
  return { x: question.x + 3, y: 2 * question.y - passages.y }
}

test('adds an input, names it, applies it and runs the system', async ({ lab }) => {
  await add(lab)
  await holds(lab, [...FIRST, 'report > ranker.report'])
  await expect(waiting(lab)).toHaveAttribute('data-waiting', 'report')
  // the name is selected, so typing replaces it, and the line follows
  await lab.keyboard.type('source')
  await expect(first(lab)).toHaveText(line('source'))
  await expect(waiting(lab)).toHaveAttribute('data-waiting', 'source')
  await holds(lab, [...FIRST, 'report > ranker.source'])

  // it still waits after a reload, and a press on its end opens the code
  await expect(lab.getByText('Saved', { exact: true })).toBeVisible()
  await lab.reload()
  await expect(waiting(lab)).toHaveAttribute('data-waiting', 'source')
  await lab.locator('button[title="Apply the code to connect"]').click()
  await first(lab).click()
  await lab.keyboard.press('ControlOrMeta+Enter')
  await expect(waiting(lab)).toHaveCount(0)
  await lab.getByRole('button', { name: 'Send the request' }).click()
  await lab.getByRole('button', { name: 'Fast-forward' }).click()
  const latest = async () => (await lab.request.get(`/api/labs/${lab.url().split('/').at(-1)}/requests/latest`)).json()
  await expect.poll(async () => (await latest()).state).toBe('finished')
  const { traces, inputs, system } = await latest()
  const named = (name: string) => Object.keys(system.names).find((id) => system.names[id] === name)!
  const ranker = traces.find(({ worker }: { worker: string }) => worker === named('ranker'))
  expect(ranker.inputs.source).toEqual(inputs[named('report')])
})

test('undoes an added input with its parameter, and keeps other code', async ({ lab }) => {
  await add(lab)
  await lab.keyboard.press('ControlOrMeta+End')
  await lab.keyboard.type('# mine')
  await lab.getByRole('button', { name: 'Undo connect' }).click()
  await holds(lab, FIRST)
  await expect(first(lab)).toHaveText(line())
  await expect(editor(lab)).toContainText('# mine')
  await lab.getByRole('button', { name: 'Redo connect' }).click()
  await holds(lab, [...FIRST, 'report > ranker.report'])
  await expect(first(lab)).toHaveText(line('report'))
})

test('moves a line to a renamed input once applied, and leaves an applied input on undo', async ({ lab }) => {
  await add(lab)
  await lab.keyboard.press('ControlOrMeta+Enter')
  await expect(waiting(lab)).toHaveCount(0)
  await rename(lab, 'report', 'source')
  await holds(lab, [...FIRST, 'report > ranker.report'])
  await lab.keyboard.press('ControlOrMeta+Enter')
  await holds(lab, [...FIRST, 'report > ranker.source'])
  await lab.getByRole('button', { name: 'Undo connect' }).click()
  await holds(lab, FIRST)
  await expect(first(lab)).toHaveText(line('source'))
})

// types another name over a parameter without a type, letter by letter
async function rename(page: Page, from: string, to: string) {
  await first(page).click()
  await page.keyboard.press('End')
  for (let step = 0; step < ') -> str:'.length; step++) await page.keyboard.press('ArrowLeft')
  for (let step = 0; step < from.length; step++) await page.keyboard.press('Backspace')
  await page.keyboard.type(to)
}

test('says why a broken first line takes no input', async ({ lab }) => {
  await lab.getByRole('button', { name: /^Function ranker/ }).click()
  await first(lab).click()
  await lab.keyboard.press('End')
  for (let step = 0; step < ' -> str:'.length; step++) await lab.keyboard.press('ArrowLeft')
  await lab.keyboard.press('Backspace')
  await pull(lab, await startOf(lab, 'report'), await below(lab), 'The first line of its code has to be fixed before it can take an input')
  await lab.mouse.up()
  await holds(lab, FIRST)
  await expect(waiting(lab)).toHaveCount(0)
})
