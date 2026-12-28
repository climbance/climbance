import { test as base, expect, type Page } from '@playwright/test'

export { expect, type Page }

// Opens a new lab, and fails the test when its page throws.
export const test = base.extend<{ lab: Page }>({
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
