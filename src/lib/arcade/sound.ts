import { audioContext } from '../audio/context'
import { playFanfare, playShatter, playStop, playTick, tone } from '../audio/sounds'
import { DEAF_TAIL_S, SOUND_S, type SoundName } from './types'
import { HIGH_HZ, LOW_HZ } from './voice'

/** A tone that keeps its volume to the end, so that everybody hears whether it is short or long. */
async function hold(hz: number, durationS: number, volume: number): Promise<void> {
  const context = await audioContext()
  const start = context.currentTime
  const oscillator = new OscillatorNode(context, { frequency: hz, type: 'triangle' })
  const gain = new GainNode(context, { gain: 0 })
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.02)
  gain.gain.setValueAtTime(volume, start + durationS - 0.04)
  gain.gain.linearRampToValueAtTime(0, start + durationS)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + durationS)
}

async function melody(notes: [hz: number, start: number, duration: number][], volume = 0.25): Promise<void> {
  const context = await audioContext()
  for (const [hz, start, duration] of notes) tone(context, hz, start, duration, volume)
}

const PLAY: Record<SoundName, () => Promise<void>> = {
  tick: playTick,
  go: () => melody([[880, 0, 0.3]]),
  point: () =>
    melody([
      [784, 0, 0.12],
      [1175, 0.1, 0.2],
    ]),
  next: () =>
    melody([
      [523, 0, 0.18],
      [659, 0.15, 0.18],
      [784, 0.3, 0.2],
    ]),
  crash: playShatter,
  lose: playStop,
  win: playFanfare,
}

/** Sounds of the games. The voice is deaf while one plays, or the app would hear itself. */
export class Sounds {
  private deafUntil = 0

  get playing(): boolean {
    return performance.now() < this.deafUntil
  }

  play = (name: SoundName): void => {
    this.deafen(SOUND_S[name])
    void PLAY[name]()
  }

  note = (position: number, durationS: number): void => {
    this.deafen(durationS)
    void hold(LOW_HZ * (HIGH_HZ / LOW_HZ) ** position, durationS, 0.3)
  }

  private deafen(durationS: number): void {
    this.deafUntil = Math.max(this.deafUntil, performance.now() + (durationS + DEAF_TAIL_S) * 1000)
  }
}
