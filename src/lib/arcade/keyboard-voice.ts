import type { Sounds } from './sound'
import type { Voice } from './voice'

const FRAME_S = 1024 / 48000
/** Musical steps per second while an arrow key is held. */
const GLIDE_OCTAVES = 1.2

/**
 * Only in development, with ?tastatur in the address: the keyboard replaces the microphone.
 * Space screams, up and down change the pitch, left and right the loudness. Tests set window.fakeVoice directly.
 */
export function startKeyboardVoice(voice: Voice, sounds: Sounds): (() => void) | null {
  if (!new URLSearchParams(location.search).has('tastatur')) return null
  const fake = { on: false, hz: 500, db: 100, noise: false }
  Object.assign(window, { fakeVoice: fake, voice })
  const held = new Set<string>()
  const down = (event: KeyboardEvent) => {
    held.add(event.key)
    if (event.key === ' ') {
      fake.on = true
      event.preventDefault()
    }
  }
  const up = (event: KeyboardEvent) => {
    held.delete(event.key)
    if (event.key === ' ') fake.on = false
  }
  addEventListener('keydown', down)
  addEventListener('keyup', up)
  let last = performance.now()
  const timer = setInterval(() => {
    // As many frames as time has passed; timers are not exact.
    for (; performance.now() - last >= FRAME_S * 1000; last += FRAME_S * 1000) {
      fake.hz *= 2 ** (((held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0)) * GLIDE_OCTAVES * FRAME_S)
      fake.db += ((held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0)) * 30 * FRAME_S
      if (sounds.playing) voice.mute(FRAME_S)
      else if (fake.on)
        voice.push({ db: fake.db, hz: fake.noise ? null : fake.hz, clipped: false, peakDb: fake.db - 3, medianDb: fake.db - (fake.noise ? 12 : 50) }, FRAME_S)
      else voice.push({ db: 45, hz: null, clipped: false, peakDb: 30, medianDb: 20 }, FRAME_S)
    }
  }, 10)
  return () => {
    clearInterval(timer)
    removeEventListener('keydown', down)
    removeEventListener('keyup', up)
  }
}
