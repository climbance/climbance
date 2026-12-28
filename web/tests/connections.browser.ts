import { expect, test } from './opened.ts'
import { centre, EMPTY, endOf, FIRST, holds, lines, nameOf, pull, startOf, undo, without } from './pulling.ts'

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
