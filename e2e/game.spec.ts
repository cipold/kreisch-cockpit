import { icons } from '@iconify-json/fluent-emoji'
import type { Locator } from '@playwright/test'
import { expect, misfits, openAdmin, shot, test } from './fixtures'

const drawnFace = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="600" height="600">${icons.icons.girl!.body}</svg>`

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
  await expect(page.locator('.profile img')).toBeVisible()
  await expect(page.getByRole('link', { name: 'GIF' })).toBeVisible()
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
  await expect(page.locator('.row img')).toHaveCount(3)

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
  await expect(page.locator('.row img')).toHaveCount(3)
})

test('the GIF ends with a zoom to the face, found on the device', async ({ page }) => {
  test.setTimeout(60_000)
  const foreign: string[] = []
  page.on('request', (request) => {
    if (/^https?:\/\/(?!localhost)/.test(request.url())) foreign.push(request.url())
  })
  // A drawn face far on the right in front of a blue wall instead of the camera.
  await page.evaluate(async (svg) => {
    const image = new Image()
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 960, height: 720 })
    const context = canvas.getContext('2d')!
    setInterval(() => {
      context.fillStyle = '#0000ff'
      context.fillRect(0, 0, 960, 720)
      context.drawImage(image, 580, 200, 300, 300)
    }, 50)
    const { mediaDevices } = navigator
    const original = mediaDevices.getUserMedia.bind(mediaDevices)
    mediaDevices.getUserMedia = (constraints) => (constraints?.video ? Promise.resolve(canvas.captureStream(20)) : original(constraints))
  }, drawnFace)
  await page.getByRole('button', { name: 'START' }).click()
  await expect(page.locator('.profile img')).toBeVisible({ timeout: 20_000 })
  await shot(page, '10-zoom')
  if (process.env.SCREENSHOTS) {
    const download = page.waitForEvent('download')
    await page.getByRole('link', { name: 'GIF' }).click()
    await (await download).saveAs(`${process.env.SCREENSHOTS}/zoom.gif`)
  }
  /** Share of the wall in the first and in the last picture of the GIF, which the face covers more and more. */
  const { count, wall } = await page.getByRole('link', { name: 'GIF' }).evaluate(async (link: HTMLAnchorElement) => {
    const decoder = new ImageDecoder({ data: await (await fetch(link.href)).arrayBuffer(), type: 'image/gif' })
    await Promise.all([decoder.tracks.ready, decoder.completed])
    const count = decoder.tracks.selectedTrack!.frameCount
    const wall = []
    for (const frameIndex of [0, count - 1]) {
      const { image } = await decoder.decode({ frameIndex })
      const context = new OffscreenCanvas(240, 240).getContext('2d')!
      context.drawImage(image, 0, 0)
      const { data } = context.getImageData(0, 0, 240, 240)
      let blue = 0
      for (let i = 0; i < data.length; i += 4) if (data[i + 2]! > 200 && data[i]! < 60 && data[i + 1]! < 60) blue++
      wall.push(blue / (240 * 240))
    }
    return { count, wall }
  })
  expect(count).toBeGreaterThan(8)
  expect(wall[0]).toBeGreaterThan(0.75)
  expect(wall[1]).toBeLessThan(0.6)
  expect(foreign).toEqual([])
})

for (const reason of ['missing', 'switched off'])
  test(`the animals stay when the camera is ${reason}`, async ({ page }) => {
    test.setTimeout(60_000)
    const cameraRequests = await page.evaluateHandle((missing) => {
      const requests: string[] = []
      const { mediaDevices } = navigator
      const original = mediaDevices.getUserMedia.bind(mediaDevices)
      mediaDevices.getUserMedia = (constraints) => {
        if (!constraints?.video) return original(constraints)
        requests.push('video')
        return missing ? Promise.reject(new DOMException('No camera', 'NotFoundError')) : original(constraints)
      }
      return requests
    }, reason === 'missing')
    if (reason === 'switched off') {
      await openAdmin(page)
      await page.getByLabel('GIFs aufnehmen').uncheck()
      await page.getByRole('button', { name: 'Zurück' }).click()
    }
    await page.getByRole('button', { name: 'START' }).click()
    await page.getByLabel('Wie heißt du?').fill('Mia', { timeout: 20_000 })
    await expect(page.locator('.profile .emoji')).toBeVisible()
    await page.getByRole('button', { name: 'Speichern', exact: true }).click()
    await expect(page.locator('.row .animal .emoji')).toHaveCount(3)
    await expect(page.locator('.row img')).toHaveCount(0)
    expect(await cameraRequests.jsonValue()).toHaveLength(reason === 'missing' ? 1 : 0)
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
  await page.getByRole('button', { name: 'START' }).click()
  await page.getByLabel('Wie heißt du?').fill('Mia', { timeout: 20_000 })
  expect(await misfits(page, '.cards section', 'h2, p, .animal')).toEqual([])
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  const row = page.getByRole('button', { name: /^Platz 1/ }).first()
  await expect(row).toBeVisible()
  expect(await misfits(page, '.row', '.text, .animal')).toEqual([])
  await row.click()
  await expect(page.locator('.who')).toBeVisible()
  expect(await misfits(page, '.instruments', '.clock, canvas')).toEqual([])
  await page.getByRole('button', { name: 'Zurück' }).click()
  await openAdmin(page)
  expect(await misfits(page, 'main section', 'button')).toEqual([])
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
