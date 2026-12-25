import { test, expect, type Page } from '@playwright/test'
import { Chess } from 'chess.js'

/** White (the player) loses to Amara in seven moves: 5. Nxf7, 6. Rf1 and 7. Be2 are mistakes. */
const GAME = 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'.split(' ')

async function openVerdict(page: Page, sans = GAME, playerColor = 'w') {
  const chess = new Chess()
  const history = [chess.fen(), ...sans.map((san) => (chess.move(san), chess.fen()))]
  const save = {
    version: 3,
    chapterIndex: 1,
    sceneIndex: 8,
    highestUnlockedChapter: 1,
    lastScreen: 'play',
    completedSceneIds: ['c1-intro'],
    completedPuzzleIds: [],
    matchHistory: [],
    inProgress: {
      mode: 'match', chapterIndex: 1, sceneIndex: 8, fen: chess.fen(), history, sanLog: sans, sanQuality: sans.map(() => null),
      playerColor, calibrationMoves: 0, scriptedMoveIndex: 0,
      sceneTendencies: { flankPawnPushes: 0, earlyQueenMoves: 0, repeatedChecksWithoutGain: 0 },
    },
  }
  await page.addInitScript((value) => {
    if (!localStorage.getItem('calculus-of-kings-progress-v3')) localStorage.setItem('calculus-of-kings-progress-v3', value)
  }, JSON.stringify(save))
  await page.goto('./')
  await expect(page.locator('#btn-reward-review')).toBeVisible()
  await page.waitForTimeout(450) /* a sheet ignores the press that opened it */
}
const square = (page: Page, sq: string) => page.locator(`.review [data-square="${sq}"]`)
const judged = (page: Page) => expect(page.locator('#review-count')).toHaveText('3 costly moves', { timeout: 30_000 })

for (const [w, h] of [[390, 844], [360, 640], [844, 390], [1440, 900]] as const) {
  test(`review: step through, see the better move, try again, at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await openVerdict(page)
    const lesson = await page.locator('.recap-study__line').textContent()
    await page.locator('#btn-reward-review').click()

    /* It opens on the move the sheet named, in the sheet's words. */
    const say = page.locator('#review-say')
    await expect(say).toHaveText(lesson!)
    await judged(page)
    const board = page.locator('.review .practice__board')
    const before = await board.boundingBox()
    expect(before!.width).toBeGreaterThan(275)
    for (const id of ['back', 'first', 'prev', 'next', 'last', 'slip', 'better', 'study']) {
      const control = page.locator(`#review-${id}`)
      await expect(control).toBeInViewport({ ratio: 1 })
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }

    await page.locator('#review-first').click()
    await expect(say).toHaveText('The first position. You had White.')
    await page.keyboard.press('ArrowRight')
    await expect(square(page, 'e4')).toHaveAttribute('data-piece', 'wp')
    await page.locator('#review-slip').click()
    await expect(say).toHaveText('5. You played Nxf7. It cost about 2 pawns. Better was Bxf7+.')
    await page.locator('#review-better').click()
    await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wb')
    await expect(say).toContainText('Bxf7+ instead of Nxf7. Amara’s best answer is')
    await page.locator('#review-better').click()
    await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wn')
    await page.locator('#review-last').click()
    await expect(say).toHaveText('7... Amara played Nf3#. Checkmate.')
    expect(await board.boundingBox(), 'the board never moves').toEqual(before)

    /* A finger on the curve. */
    const arc = (await page.locator('#review-arc').boundingBox())!
    await page.mouse.click(arc.x + arc.width / 2, arc.y + arc.height / 2)
    await expect(page.locator('#review-at')).toHaveValue('7')
    await expect(page.locator('#review-at')).toHaveAttribute('aria-valuetext', /^4\. Nxe5, /)

    await page.keyboard.press('Escape')
    await expect(page.locator('#btn-reward-review')).toBeFocused()
    await page.waitForTimeout(450)
    await page.keyboard.press('Enter')
    await judged(page)
    await page.locator('#review-first').click()
    await page.locator('#review-slip').click()
    await expect(page.locator('#review-study')).toHaveText('Play from move 5')
    await page.locator('#review-study').click()
    await expect(page.locator('#reward-overlay')).toBeHidden()
    await expect(page.locator('.board-guide')).toContainText('5. Nxf7 cost about 2 pawns — the archive preferred Bxf7+. Try it')
    await expect(page.locator('#screen-play [data-square="e5"]')).toHaveAttribute('data-piece', 'wn')
    expect(errors).toEqual([])
  })
}

test('review: the browser’s Back returns to the verdict, and Tab stays inside', async ({ page }) => {
  await openVerdict(page)
  await page.locator('#btn-reward-review').click()
  await judged(page)
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.review')))).toBe(true)
  }
  await page.goBack()
  await expect(page.locator('.review')).toHaveCount(0)
  await expect(page.locator('#btn-reward-review')).toBeVisible()
})

test('review: a won game can be reviewed but not played on', async ({ page }) => {
  await openVerdict(page, 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'.split(' '))
  await page.locator('#btn-reward-review').click()
  await expect(page.locator('#review-study')).toBeHidden()
  await page.locator('#review-last').click()
  await expect(page.locator('#review-say')).toContainText('4. You played Qxf7#. The strongest move.')
})

test('places: behind the story, on the cards and at the title, and never behind a board', async ({ page }) => {
  const background = (selector: string, pseudo?: string) =>
    page.locator(selector).first().evaluate((el, p) => getComputedStyle(el, p).backgroundImage, pseudo)
  await page.goto('./')
  await expect(page.locator('.title-hero__plate')).toHaveAttribute('data-place', 'title')
  expect(await background('.title-hero__plate')).toContain('blob:')
  await page.locator('#btn-enter-archive').click()
  const card = page.locator('.chapter-row[data-chapter="prologue"]')
  await expect(card).toHaveAttribute('data-place', 'prologue')
  expect(await background('.chapter-row .chapter-btn')).toContain('blob:')
  await card.locator('.chapter-btn').click()
  await expect(page.locator('.lab-overlay')).toHaveAttribute('data-place', 'prologue')
  expect(await background('.lab-overlay__scrim', '::before')).toContain('blob:')
  await page.locator('#btn-skip-ahead').click()
  await expect(page.locator('#screen-play')).toHaveClass(/board-scene/)
  expect(await background('.lab-overlay__scrim', '::before')).toBe('none')
})

test('review and places open offline after one online visit', async ({ page, context }) => {
  await openVerdict(page)
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const urls: string[] = []
          for (const key of await caches.keys()) urls.push(...(await (await caches.open(key)).keys()).map((r) => r.url))
          return [/reviewScreen.*\.js/, /reviewScreen.*\.css/, /places.*\.js/, /places.*\.css/, /aiSearch\.worker/].every((file) => urls.some((u) => file.test(u)))
        }),
      { timeout: 20_000 },
    )
    .toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.lab-overlay')).toHaveAttribute('data-place', 'ch1')
  await page.waitForTimeout(450)
  await page.locator('#btn-reward-review').click()
  await judged(page)
})
