import { expect, misfits, shot, test } from './fixtures'

const GAMES = ['Vulkan', 'Drache', 'Monster', 'Ampel', 'Staffel', 'Flieger', 'Landung', 'Echo']

test.describe('with one child that screams again and again at the same pitch', () => {
  // Its stable pitch is in the middle of the fifth of the eight games.
  test.use({ scream: { hz: 710, durationS: 1.3, amplitude: 0.5, leadS: 1.2, tailS: 0.3 } })

  test('a game is chosen and started only with the voice', async ({ page }) => {
    test.setTimeout(60_000)
    await page.getByRole('button', { name: 'SPIELE' }).click()
    await expect(page.getByText('Nochmal genauso kreischen: Staffel!')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Kreisch-Staffel' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('score')).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(2000)
    await shot(page, '11-game')
    await page.getByRole('button', { name: 'Pause' }).click()
    await page.getByRole('button', { name: 'Anderes Spiel' }).click()
    await expect(page.getByRole('heading', { name: 'Spiele' })).toBeVisible()
  })
})

test.describe('in silence', () => {
  test.use({ scream: null })

  test('the games can be tapped, and everything fits into windows of any size', async ({ page }) => {
    test.setTimeout(90_000)
    await page.getByRole('button', { name: 'SPIELE' }).click()
    await expect(page.locator('.card')).toHaveCount(GAMES.length)
    expect(await misfits(page, '.card', 'img, .title')).toEqual([])
    for (const title of GAMES) {
      await page.setViewportSize({ width: 1024, height: 768 })
      await page.locator('.card', { hasText: title }).click()
      expect(await misfits(page, 'main', 'h1, .goal, li, .go')).toEqual([])
      await page.setViewportSize({ width: 1024, height: 768 })
      await page.getByRole('button', { name: 'Zurück' }).click()
    }
    await page.getByRole('button', { name: 'Zurück' }).click()
    await expect(page.getByRole('button', { name: 'START' })).toBeVisible()
  })
})
