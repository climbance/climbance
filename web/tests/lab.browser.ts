import { test as base, expect, type Page } from '@playwright/test'

// Opens a new lab, and fails the test when its page throws.
const test = base.extend<{ lab: Page }>({
  lab: async ({ page, baseURL }, provide) => {
    const thrown: Error[] = []
    page.on('pageerror', (error) => thrown.push(error))
    expect(await page.request.get('/api/auth/dev')).toBeOK()
    const made = await page.request.post('/api/labs', {
      headers: { origin: baseURL! },
      data: { client_id: crypto.randomUUID(), scenario: 'open-lab' },
    })
    expect(made).toBeOK()
    await page.goto(`/ai-engineering/lab/${(await made.json()).id}`)
    await provide(page)
    expect(thrown).toEqual([])
  },
})

const splitter = async (page: Page) => (await page.getByRole('button', { name: /^Function splitter/ }).boundingBox())!

// Presses the splitter and moves it down, still held; returns where it stood.
const hold = async (page: Page) => {
  await page.getByRole('button', { name: /^Function splitter/ }).waitFor()
  const at = await splitter(page)
  const x = at.x + at.width / 2
  const y = at.y + at.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y + 60, { steps: 5 })
  await expect.poll(async () => (await splitter(page)).y).toBeGreaterThan(at.y + 30)
  return at
}

const backAt = (page: Page, y: number) => expect.poll(async () => (await splitter(page)).y).toBeCloseTo(y, 0)

test('moves a function with the pointer, and undoes it', async ({ lab }) => {
  const before = await hold(lab)
  const saved = lab.waitForResponse((response) => response.url().endsWith('/places'))
  await lab.mouse.up()
  expect((await saved).ok()).toBe(true)
  expect((await splitter(lab)).y).toBeGreaterThan(before.y + 30)
  await lab.keyboard.press('Control+z')
  await backAt(lab, before.y)
})

test('puts a held function back on Escape', async ({ lab }) => {
  const before = await hold(lab)
  await lab.keyboard.press('Escape')
  await backAt(lab, before.y)
  await lab.mouse.up()
  await backAt(lab, before.y)
})

test('opens the value whose dot is pressed', async ({ lab }) => {
  await lab.getByRole('button', { name: 'Send the request' }).click()
  await lab.getByRole('button', { name: 'Fast-forward' }).click()
  const dot = (await lab.getByRole('button', { name: 'Output of splitter' }).boundingBox())!
  await lab.mouse.click(dot.x + dot.width / 2, dot.y + dot.height / 2)
  await expect(lab.getByRole('heading', { name: 'Output of splitter' })).toBeVisible()
})
