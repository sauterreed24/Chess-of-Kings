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

async function seed(page: Page, store: object = { suspects: SUSPECTS, mistakes: [], readPast: true }) {
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key!)) localStorage.setItem(key!, value!)
    },
    [KEY, JSON.stringify(store)],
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

test('Back with the promotion picker open closes both and records nothing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const mistake = { fen: '8/P6k/8/8/8/8/7K/8 w - - 0 1', played: 'Kg2', rival: 'Amara', best: 'a8=Q', bestCp: 900, playedCp: 0, solved: 0, due: 0 }
  await seed(page, { suspects: [], mistakes: [mistake], readPast: true })
  await page.locator('#daily-ribbon [data-practice]').click()
  await expect(page.getByRole('dialog', { name: 'Practice your mistakes' })).toBeVisible()
  await play(page, 'a7', 'a8')
  await expect(page.locator('.promo-panel')).toBeVisible()
  await page.waitForTimeout(400)
  expect((await page.locator('.promo-panel').boundingBox())!.x).toBeGreaterThanOrEqual(0)
  await page.goBack()
  await expect(page.locator('.practice')).toHaveCount(0)
  await expect(page.locator('.promo-panel, .promo-backdrop')).toHaveCount(0)
  await expect(page.locator('#daily-ribbon [data-practice]')).toBeFocused()
  await expect(page.locator('#reward-overlay')).toHaveAttribute('aria-label', 'Rewards and unlocks')
  expect((await readStore(page)).mistakes).toEqual([mistake])
})

test('focus lands on a real control when nothing is left to practice', async ({ page }) => {
  await seed(page, { suspects: [{ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', played: 'e4', rival: 'Amara' }], mistakes: [], readPast: true })
  await page.locator('#daily-ribbon [data-practice]').click()
  await expect(page.locator('#practice-title')).toHaveText('Nothing to practice now')
  /* A sheet ignores Escape for its first 400 ms. */
  await page.waitForTimeout(450)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-practice]')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON')
})

test('a position proven during the "once more" round waits for the next sitting', async ({ page }) => {
  await page.addInitScript(() => {
    /* The background check answers only when the test lets it. */
    const post = Worker.prototype.postMessage
    const held: (() => void)[] = []
    Object.assign(window, { letGo: () => held.splice(0).forEach((send) => send()) })
    Worker.prototype.postMessage = function (this: Worker, message: { withBest?: boolean }) {
      if (message.withBest) held.push(() => post.call(this, message))
      else post.call(this, message)
    }
  })
  const [amara, edred] = SUSPECTS
  await seed(page, {
    suspects: [amara],
    mistakes: [{ ...edred, best: 'Nc3', bestCp: -60, playedCp: -30_000, solved: 0, due: 0 }],
    readPast: true,
  })
  await page.locator('#daily-ribbon [data-practice]').click()
  await page.locator('#practice-show').click()
  await page.locator('#practice-go').click()
  await expect(page.locator('#practice-count')).toHaveText('Once more: 2 of 2')
  await page.evaluate(() => (window as unknown as { letGo(): void }).letGo())
  await expect.poll(async () => (await readStore(page)).mistakes.length).toBe(2)
  await expect(page.locator('#practice-count')).toHaveText('Once more: 2 of 2')
  await page.locator('#practice-show').click()
  await expect(page.locator('#practice-go')).toHaveText('Finish')
  await page.locator('#practice-go').click()
  await expect(page.locator('#practice-title')).toHaveText('0 of 1 found at the first try')
  await expect(page.locator('#practice-go')).toHaveText('1 more position')
  /* The board is hidden now: Tab goes between the two buttons. */
  await expect(page.locator('#practice-go')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#practice-close')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#practice-go')).toBeFocused()
  await page.locator('#practice-go').click()
  await expect(page.locator('#practice-title')).toHaveText('Amara, move 3')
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
