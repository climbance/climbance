import { expect, test, type Page } from './opened.ts'
import { FIRST, holds, undo } from './pulling.ts'

const part = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Function ${name}`) })

test('removes a clicked function with its lines, and undoes it', async ({ lab }) => {
  await part(lab, 'ranker').click()
  await lab.keyboard.press('Backspace')
  await expect(part(lab, 'ranker')).toHaveCount(0)
  await holds(lab, ['report > splitter.report'])
  // the canvas has the focus, so the key reaches it
  await undo(lab)
  await expect(part(lab, 'ranker')).toBeVisible()
  await holds(lab, FIRST)
})

test('removes several at once, and undoes them as one', async ({ lab }) => {
  await part(lab, 'splitter').click({ modifiers: ['Shift'] })
  await part(lab, 'ranker').click({ modifiers: ['Shift'] })
  await lab.keyboard.press('Delete')
  await holds(lab, [])
  await expect(lab.getByRole('button', { name: /^Function / })).toHaveCount(0)
  await lab.getByRole('button', { name: 'Undo remove' }).click()
  await holds(lab, FIRST)
  await lab.getByRole('button', { name: 'Redo remove' }).click()
  await holds(lab, [])
})

test('deletes text alone in the editor and in the name', async ({ lab }) => {
  await part(lab, 'ranker').click()
  await lab.locator('[data-worker]:visible .cm-content').click()
  await lab.keyboard.press('ControlOrMeta+End')
  await lab.keyboard.type('# mine')
  await lab.keyboard.press('Backspace')
  await expect(lab.locator('[data-worker]:visible .cm-content')).toContainText('# min')
  await lab.getByRole('button', { name: 'Rename ranker' }).click()
  await lab.keyboard.press('Backspace')
  await expect(lab.getByRole('textbox', { name: 'Name of the function' })).toHaveValue('')
  await lab.keyboard.press('Escape')
  await expect(part(lab, 'ranker')).toBeVisible()
  await holds(lab, FIRST)
})

test('removes a function while a request runs, whose answer still comes', async ({ lab }) => {
  await part(lab, 'ranker').click()
  await lab.getByRole('button', { name: 'Send the request' }).click()
  await expect(lab.getByRole('button', { name: 'Fast-forward' })).toBeVisible()
  await part(lab, 'ranker').click()
  await lab.keyboard.press('Delete')
  await expect(part(lab, 'ranker')).toHaveCount(0)
  await lab.getByRole('button', { name: 'Fast-forward' }).click()
  await expect(lab.getByRole('button', { name: 'Send the request' })).toBeVisible()
  const latest = await (await lab.request.get(`/api/labs/${lab.url().split('/').at(-1)}/requests/latest`)).json()
  expect(latest.state).toBe('finished')
  await expect(lab.locator('section[aria-label="Answer"]')).toContainText(String(latest.output).slice(0, 30))
})
