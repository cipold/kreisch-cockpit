import type { Locator } from '@playwright/test'
import { expect, openAdmin, shot, test } from './fixtures'

test('a whole round: scream, save, list, replay, manage names', async ({ page }) => {
  test.setTimeout(60_000)
  await shot(page, '01-home-empty')
  await page.getByRole('button', { name: 'START' }).click()
  await expect(page.getByText('Hol tief Luft!')).toBeVisible()
  // The digits start larger than the screen; that must not bring up a scrollbar at any moment of the animation.
  const overflow = await page.evaluate(async () => {
    const { documentElement: root } = document
    let most = 0
    for (const end = performance.now() + 1200; performance.now() < end; await new Promise(requestAnimationFrame))
      most = Math.max(most, root.scrollHeight - root.clientHeight, root.scrollWidth - root.clientWidth)
    return most
  })
  expect(overflow).toBe(0)
  await shot(page, '02-countdown')
  await expect(page.getByText('LOS! Kreisch!')).toBeVisible()
  await expect(page.getByText('Weiter, weiter, weiter!')).toBeVisible()
  await page.waitForTimeout(1500)
  await shot(page, '03-screaming')
  await expect(page.getByText('STOPP!')).toBeVisible()
  await page.waitForTimeout(500)
  await shot(page, '04-stopped')

  await expect(page.getByLabel('Wie heißt du?')).toBeVisible()
  await expect(page.getByText('Neuer Rekord!')).toHaveCount(3)
  await page.waitForTimeout(700)
  await shot(page, '05-result')
  const seconds = await page.locator('section.long .value').innerText()
  expect(Math.abs(parseFloat(seconds.replace(',', '.')) - 2.5)).toBeLessThanOrEqual(0.15)
  await page.getByLabel('Wie heißt du?').fill('Mia')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()

  const rows = page.getByRole('button', { name: /^Platz 1: Mia/ })
  await expect(rows).toHaveCount(3)
  await page.reload()
  await expect(rows).toHaveCount(3)

  await rows.first().click()
  await expect(page.getByTestId('seconds')).toHaveText(seconds.replace(/\s*s$/, ''), { timeout: 8000 })
  await shot(page, '06-replay')
  await page.getByRole('button', { name: 'Zurück' }).click()

  await openAdmin(page)
  await page.getByRole('button', { name: 'Mia umbenennen' }).click()
  await page.getByLabel('Neuer Name').fill('Pia')
  await page.getByRole('button', { name: 'Umbenennen', exact: true }).click()
  await expect(page.getByText('Pia', { exact: false }).first()).toBeVisible()
  await shot(page, '07-admin')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Sicherung speichern' }).click()
  const backup = await (await download).path()
  if (process.env.SCREENSHOTS) await (await download).saveAs(`${process.env.SCREENSHOTS}/sicherung.zip`)
  await page.getByRole('button', { name: 'Pia löschen' }).click()
  await page.getByRole('button', { name: 'Löschen', exact: true }).click()
  await expect(page.getByText('Noch hat niemand gekreischt.')).toBeVisible()
  await page.getByLabel('Sicherung einlesen').setInputFiles(backup)
  await expect(page.getByText('Die Sicherung wurde eingelesen.')).toBeVisible()
  await page.getByRole('button', { name: 'Okay' }).click()
  await page.getByRole('button', { name: 'Zurück' }).click()
  await expect(page.getByRole('button', { name: /^Platz 1: Pia/ })).toHaveCount(3)
})

test('earlier names are offered and can be tapped', async ({ page }) => {
  test.setTimeout(60_000)
  for (const round of [1, 2]) {
    await page.getByRole('button', { name: 'START' }).click()
    await expect(page.getByLabel('Wie heißt du?')).toBeVisible({ timeout: 20_000 })
    if (round === 1) {
      await expect(page.getByText('Du kreischst wie ein Papagei!')).toBeVisible()
      await page.getByLabel('Wie heißt du?').fill('Maximilian Fritz')
    } else {
      await shot(page, '08-suggestions')
      await page.getByRole('button', { name: 'Maximilian Fritz' }).click()
      await expect(page.getByLabel('Wie heißt du?')).toHaveValue('Maximilian Fritz')
    }
    await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  }
  const rows = page.getByRole('button', { name: /^Platz \d: Maximilian Fritz/ })
  await expect(rows).toHaveCount(3)
  await expect(rows.first().locator('.listen')).toHaveCSS('opacity', '0')
  await rows.first().hover()
  await expect(rows.first().locator('.listen')).toHaveCSS('opacity', '1')
  const cut = await page.locator('.name').evaluateAll((names) => names.filter((name) => name.scrollWidth > name.clientWidth).length)
  expect(cut).toBe(0)
  const tooWide = await page
    .locator('.row')
    .evaluateAll((rows) => rows.filter((row) => row.getBoundingClientRect().right > row.closest('section')!.getBoundingClientRect().right).length)
  expect(tooWide).toBe(0)

  await openAdmin(page)
  await page.getByRole('button', { name: 'Debug-Ansicht' }).click()
  await page.getByLabel('Gespeicherte Aufnahme').selectOption({ index: 1 })
  await expect(page.locator('.source')).toContainText('Maximilian Fritz')
  await page.getByLabel('Zeit').fill('60')
  await expect(page.locator('dl')).toContainText(/Kreischen\s*ja/)
  await page.waitForTimeout(200)
  await shot(page, '10-debug-recording')
})

test.describe('without a scream', () => {
  test.use({ scream: null })

  test('the round ends with a hint', async ({ page }) => {
    await page.getByRole('button', { name: 'START' }).click()
    await expect(page.getByText(/Nichts gehört/)).toBeVisible({ timeout: 20_000 })
    await page.getByRole('button', { name: 'Okay' }).click()
    await expect(page.getByRole('button', { name: 'START' })).toBeVisible()
  })
})

test('every screen fits into windows of any size', async ({ page }) => {
  test.setTimeout(60_000)
  // Around the limits between the layouts, and some odd sizes.
  const widths = [320, 375, 520, 600, 601, 700, 701, 768, 800, 959, 960, 1024, 1366]
  const heights = [340, 480, 511, 559, 560, 600, 768, 1100]
  /** Sizes in which something is wider than the window or a text sticks out of its box. */
  const misfits = async (box: string, content: string) => {
    const found: string[] = []
    for (const width of widths)
      for (const height of heights) {
        await page.setViewportSize({ width, height })
        const fits = await page.evaluate(
          ([box, content]) =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll(box!)].every((outer) => {
              const o = outer.getBoundingClientRect()
              return [...outer.querySelectorAll(content!)].every((inner) => {
                const i = inner.getBoundingClientRect()
                return i.left >= o.left - 1 && i.right <= o.right + 1 && i.top >= o.top - 1 && i.bottom <= o.bottom + 1
              })
            }),
          [box, content],
        )
        if (!fits) found.push(`${width}x${height}`)
      }
    return found
  }

  await page.getByRole('button', { name: 'START' }).click()
  await page.getByLabel('Wie heißt du?').fill('Mia', { timeout: 20_000 })
  expect(await misfits('.cards section', 'h2, p, .animal')).toEqual([])
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  const row = page.getByRole('button', { name: /^Platz 1/ }).first()
  await expect(row).toBeVisible()
  expect(await misfits('.row', '.text, .animal')).toEqual([])
  await row.click()
  await expect(page.locator('.who')).toBeVisible()
  expect(await misfits('.instruments', '.clock, canvas')).toEqual([])
  await page.getByRole('button', { name: 'Zurück' }).click()
  await openAdmin(page)
  expect(await misfits('main section', 'button')).toEqual([])
})

for (const viewport of [
  { width: 360, height: 640 },
  { width: 640, height: 360 },
]) {
  test.describe(`on a small phone, ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport })

    test('nothing overlaps or leaves the screen', async ({ page }) => {
      test.setTimeout(60_000)
      const name = (step: string) => `phone-${viewport.width}-${step}`
      const box = async (locator: Locator) => (await locator.boundingBox())!
      const expectInside = async (...locators: Locator[]) => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
        for (const { x, width } of await Promise.all(locators.map(box))) {
          expect(x).toBeGreaterThanOrEqual(0)
          expect(x + width).toBeLessThanOrEqual(viewport.width)
        }
      }
      const expectApart = async (...locators: Locator[]) => {
        const boxes = await Promise.all(locators.map(box))
        const overlapping = boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .filter((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
            .map((b) => [a, b]),
        )
        expect(overlapping).toEqual([])
      }
      const instruments = [page.getByLabel('Lautstärke'), page.locator('.clock'), page.getByLabel('Tonhöhe'), page.getByLabel('Verlauf des Kreischens')]

      const start = page.getByRole('button', { name: 'START' })
      await expectInside(start)
      await start.click()
      const cancel = page.getByRole('button', { name: 'Abbrechen' })
      const prompt = page.locator('.state')
      await expect(prompt).toHaveText('LOS! Kreisch!')
      await expectApart(prompt, cancel)
      await expect(prompt).toHaveText('Weiter, weiter, weiter!')
      await expectInside(prompt, cancel)
      await expectApart(prompt, cancel, ...instruments)
      await shot(page, name('1-screaming'))
      await expect(page.getByText('STOPP!')).toBeVisible()
      await page.waitForTimeout(500)
      await shot(page, name('2-stopped'))

      await page.getByLabel('Wie heißt du?').fill('Maximilian Fritz', { timeout: 20_000 })
      const save = page.getByRole('button', { name: 'Speichern', exact: true })
      await expectInside(page.getByLabel('Wie heißt du?'), save, page.locator('section.long'))
      if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/${name('3-result')}.png`, fullPage: true })
      await save.click()

      const rows = page.getByRole('button', { name: /^Platz 1/ })
      await expect(rows).toHaveCount(3)
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
      const cut = await page
        .locator('.text')
        .evaluateAll((texts) => texts.filter((text) => text.getBoundingClientRect().height > text.closest('.row')!.getBoundingClientRect().height).length)
      expect(cut).toBe(0)
      await shot(page, name('4-home'))
      await rows.first().click()
      const who = page.locator('.who')
      await expectInside(who, page.locator('.time'))
      await expectApart(who, page.getByRole('button', { name: 'Zurück' }), page.locator('.time'), ...instruments)
      await shot(page, name('5-replay'))
    })
  })
}

test('the debug view analyzes, pauses and scrubs', async ({ page }) => {
  await openAdmin(page)
  await page.getByRole('button', { name: 'Debug-Ansicht' }).click()
  await page.getByRole('button', { name: 'Mikrofon' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.waitForTimeout(1000)
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('button', { name: 'Weiter' })).toBeVisible()
  await page.getByRole('button', { name: 'Testton' }).click()
  await page.getByLabel('Zeit').fill('120')
  const readout = page.locator('dl')
  await expect(readout).toContainText(/Klarer Peak\s*ja/)
  await expect(readout).toContainText(/Kreischen\s*ja/)
  // The curves themselves: enough pixels in the color of the level chart.
  const curvePixels = await page
    .getByTestId('chart')
    .nth(1)
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let i = 0; i < data.length; i += 4) if (data[i]! < 60 && data[i + 1]! > 180 && data[i + 2]! > 200) count++
      return count
    })
  expect(curvePixels).toBeGreaterThan(300)
  await shot(page, '09-debug')
})
