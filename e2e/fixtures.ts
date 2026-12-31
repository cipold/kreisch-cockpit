import { chromium, test as base, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { synthScream } from '../src/lib/analysis/synth'
import { encodeWav } from '../src/lib/storage/wav'

export interface FakeScream {
  hz: number
  durationS: number
  amplitude: number
}

/** A page in a browser of its own, whose microphone plays the given scream about 1.5 s after the countdown. */
export const test = base.extend<{ scream: FakeScream | null; page: Page }>({
  scream: [{ hz: 2800, durationS: 2.5, amplitude: 0.6 }, { option: true }],
  page: async ({ scream, baseURL, viewport }, use, testInfo) => {
    const file = testInfo.outputPath('microphone.wav')
    const samples = scream ? synthScream({ sampleRate: 48000, leadS: 5, tailS: 20, ...scream }) : new Float32Array(48000 * 20)
    writeFileSync(file, new Uint8Array(encodeWav(samples, 48000)))
    const browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM,
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`],
    })
    const context = await browser.newContext({ baseURL, viewport, permissions: ['microphone'] })
    context.setDefaultTimeout(5000)
    const page = await context.newPage()
    const errors: Error[] = []
    page.on('pageerror', (error) => errors.push(error))
    await page.goto('./')
    await use(page)
    await browser.close()
    if (errors.length > 0) throw errors[0]
  },
})

export { expect } from '@playwright/test'

/** Set SCREENSHOTS to a folder to keep a picture of every step. */
export async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` })
}

export async function openAdmin(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Betreuer-Menü/ }).click({ delay: 1700 })
}
