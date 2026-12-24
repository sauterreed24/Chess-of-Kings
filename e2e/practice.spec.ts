import { test, expect, type Page } from '@playwright/test'

/** 1. f3 e5 2. g4 allows Qh4#; 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 allows Qxf7#. */
const SUSPECTS = [
  {
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    played: 'Nf6',
    rival: 'Amara',
    moveNo: 3,
    before: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3', san: 'Qh5' },
  },
  {
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
    played: 'g4',
    rival: 'Edred',
    moveNo: 2,
    before: { fen: 'rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1', san: 'e5' },
  },
]
const KEY = 'calculus-of-kings-practice-v1'

async function seed(page: Page) {
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!)
    },
    [KEY, JSON.stringify({ suspects: SUSPECTS, mistakes: [], readPast: true })],
  )
  await page.goto('./')
}
const square = (page: Page, sq: string) => page.locator(`.practice [data-square="${sq}"]`)
async function play(page: Page, from: string, to: string) {
  await square(page, from).click()
  await square(page, to).click()
}
const readStore = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY)

test('a new player is not offered practice', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('#btn-enter-archive')).toBeVisible()
  await expect(page.locator('[data-practice]')).toHaveCount(0)
})

for (const [w, h] of [[390, 844], [360, 640], [844, 390], [1440, 900]] as const) {
  test(`practice: a wrong answer is punished, a right one moves on, at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await seed(page)
    await page.locator('#daily-ribbon [data-practice]').click()
    await expect(page.locator('#practice-title')).toHaveText('Edred, move 2')
    await expect(page.locator('#practice-ask')).toContainText('You played g4 here. It allowed a forced mate.')
    await expect(page.locator('#practice-face svg')).toBeVisible()

    const board = page.locator('.practice__board')
    await expect(square(page, 'e5')).toHaveAttribute('data-piece', 'bp')
    const before = await board.boundingBox()
    expect(before!.width).toBeGreaterThan(280)
    for (const control of ['#practice-hint', '#practice-show', '#practice-close']) {
      await expect(page.locator(control)).toBeInViewport({ ratio: 1 })
      expect((await page.locator(control).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }

    await play(page, 'g2', 'g4')
    await expect(page.locator('#practice-say')).toHaveText('g4 allows a forced mate: Edred answers Qh4#.')
    await expect(square(page, 'h4')).toHaveAttribute('data-piece', 'bq')
    await expect(page.locator('#practice-go')).toBeFocused()
    await expect(page.locator('#practice-go')).toBeInViewport({ ratio: 1 })
    expect(await board.boundingBox()).toEqual(before)

    await page.keyboard.press('Enter')
    await expect(square(page, 'g2')).toHaveAttribute('data-piece', 'wp')
    await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement).dataset.square)).toBeTruthy()
    await play(page, 'e2', 'e4')
    await expect(page.locator('#practice-say')).toHaveAttribute('data-tone', 'good', { timeout: 10_000 })
    await page.locator('#practice-go').click()

    await expect(page.locator('#practice-title')).toHaveText('Amara, move 3')
    await page.locator('#practice-show').click()
    await expect(page.locator('#practice-say')).toContainText('was the move.')

    await page.keyboard.press('Escape')
    await expect(page.locator('.practice')).toHaveCount(0)
    await expect(page.locator('#daily-ribbon [data-practice]')).toBeFocused()
    await expect(page.locator('#daily-ribbon [data-practice]')).toContainText('Nothing due today')
    const stored = await readStore(page)
    expect(stored.suspects).toEqual([])
    expect(stored.mistakes.map((m: { solved: number }) => m.solved)).toEqual([0, 0])
    expect(errors).toEqual([])
  })
}

test('practice works by keyboard alone, and Escape puts a piece back before it closes', async ({ page }) => {
  await seed(page)
  await page.locator('#daily-ribbon [data-practice]').press('Enter')
  await expect(page.locator('#practice-title')).toHaveText('Edred, move 2')
  await expect(square(page, 'e5')).toHaveAttribute('data-piece', 'bp')
  await square(page, 'b1').focus()
  await page.keyboard.press('Enter')
  await expect(square(page, 'b1')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(square(page, 'b1')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.practice')).toHaveCount(1)
  /* Tab leaves the board in one step. */
  await page.keyboard.press('Tab')
  await expect(page.locator('#practice-hint')).toBeFocused()
  await page.waitForTimeout(450)
  await page.keyboard.press('Escape')
  await expect(page.locator('.practice')).toHaveCount(0)
})

test('practice opens offline after one online visit', async ({ page, context }) => {
  await seed(page)
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const urls: string[] = []
          for (const key of await caches.keys()) urls.push(...(await (await caches.open(key)).keys()).map((r) => r.url))
          return [/practiceScreen.*\.js/, /practiceScreen.*\.css/, /aiSearch\.worker/].every((file) => urls.some((u) => file.test(u)))
        }),
      { timeout: 20_000 },
    )
    .toBe(true)
  await context.setOffline(true)
  await page.reload()
  await page.locator('#daily-ribbon [data-practice]').click()
  await expect(page.locator('#practice-title')).toHaveText('Edred, move 2')
})

test('the rival sits across the live board', async ({ page }) => {
  await page.goto('./')
  await page.locator('#btn-duel').click()
  await page.locator('.duel-row').first().click()
  await page.locator('#btn-start-duel').click()
  await expect(page.locator('#rival-face svg')).toBeVisible()
  const face = (await page.locator('#rival-face').boundingBox())!
  const name = (await page.locator('#ai-persona').boundingBox())!
  expect(face.x + face.width).toBeLessThanOrEqual(name.x)
})
