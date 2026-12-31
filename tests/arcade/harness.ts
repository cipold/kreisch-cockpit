import { randomFrom } from '../../src/lib/arcade/random'
import type { Stage } from '../../src/lib/arcade/stage'
import { DEAF_TAIL_S, SOUND_S, STEP_S, type GameDefinition, type RunningGame } from '../../src/lib/arcade/types'
import { DEFAULT_SETTINGS } from '../../src/lib/analysis/settings'
import { HIGH_HZ, LOW_HZ, Voice, type VoiceInput } from '../../src/lib/arcade/voice'

/** What a simulated player does at a moment: null is silence. `pitch` and `loudness` are 0 to 1 as in VoiceInput. */
export type Call = { pitch?: number; loudness?: number; laughter?: boolean } | null
export type Bot<G extends RunningGame = RunningGame> = (timeS: number, game: G) => Call

/** An ideal voice without any delay, for tests of single rules. */
export class FakeVoice implements VoiceInput {
  screaming = false
  steady = false
  noisy = false
  loudness = 0
  level = 0.05
  hz: number | null = null
  pitch = 0.5
  screamS = 0
  silentS = 1

  set(call: Call, dt = STEP_S): void {
    this.noisy = call !== null
    this.screaming = call !== null && !call.laughter
    this.loudness = call === null ? 0 : (call.loudness ?? 0.7)
    this.level = call === null ? 0.05 : 0.4 + 0.6 * this.loudness
    this.screamS = this.screaming ? this.screamS + dt : 0
    this.steady = this.screamS >= 0.3
    this.silentS = this.screaming ? 0 : this.silentS + dt
    if (!this.screaming) return
    this.pitch = call?.pitch ?? 0.5
    this.hz = LOW_HZ * (HIGH_HZ / LOW_HZ) ** this.pitch
  }
}

const FRAME_S = 1024 / 48000
/** The analysis reports the pitch of a new scream this late. */
const PITCH_DELAY_S = 0.1
/** Echo of a room full of people. */
const ECHO_DB_PER_S = 150

/** The real voice of the app, fed with frames as the microphone would deliver them: late, with an echo of the room. */
class HeardVoice {
  readonly voice = new Voice(DEFAULT_SETTINGS)
  private restS = 0
  private calledS = 0
  private db = 45
  private hz = 500
  private laughter = false

  set(call: Call, deaf: boolean, dt = STEP_S): void {
    for (this.restS += dt; this.restS >= FRAME_S; this.restS -= FRAME_S) {
      this.calledS = call === null ? 0 : this.calledS + FRAME_S
      const echoDb = this.db - ECHO_DB_PER_S * FRAME_S
      this.db = Math.max(45, echoDb, call === null ? 0 : 75 + 35 * (call.loudness ?? 0.7))
      if (call !== null) {
        this.hz = LOW_HZ * (HIGH_HZ / LOW_HZ) ** (call.pitch ?? 0.5)
        this.laughter = call.laughter ?? false
      }
      const { db, hz, laughter } = this
      const clear = !laughter && db > 65
      if (deaf) this.voice.mute(FRAME_S)
      else
        this.voice.push(
          { db, hz: clear && (call === null || this.calledS > PITCH_DELAY_S) ? hz : null, clipped: false, peakDb: db - 3, medianDb: db - (clear ? 50 : 10) },
          FRAME_S,
        )
    }
  }
}

export interface Played<G extends RunningGame> {
  game: G
  timeS: number
  sounds: string[]
}

/** Plays a game until it is over or maxS have passed. */
export function play<G extends RunningGame = RunningGame>(
  definition: GameDefinition,
  bot: Bot<G>,
  options: { seed?: number; maxS?: number; best?: number | null; onStep?: (game: G, timeS: number) => void } = {},
): Played<G> {
  const { seed = 1, maxS = 300, best = null, onStep } = options
  const sounds: string[] = []
  const heard = new HeardVoice()
  // The app is deaf while it plays a sound, and so are the simulated games.
  let deafS = 0
  const deafen = (durationS: number) => (deafS = Math.max(deafS, durationS + DEAF_TAIL_S))
  const game = definition.create({
    random: randomFrom(seed),
    best,
    sound: (name) => {
      sounds.push(name)
      deafen(SOUND_S[name])
    },
    note: (_, durationS) => {
      sounds.push('note')
      deafen(durationS)
    },
  }) as G
  let timeS = 0
  for (; timeS < maxS && !game.result; timeS += STEP_S) {
    const call = bot(timeS, game)
    heard.set(call, deafS > 0)
    deafS -= STEP_S
    game.update(STEP_S, heard.voice)
    onStep?.(game, timeS)
  }
  return { game, timeS, sounds }
}

/** A canvas that only checks: numbers must be finite, save and restore in balance. */
export function fakeStage(width: number, height: number): { stage: Stage; problems: string[]; depth: () => number } {
  const problems: string[] = []
  let depth = 0
  const target: Record<string, unknown> = { globalAlpha: 1 }
  const ctx = new Proxy(target, {
    get(_, name: string) {
      if (name in target) return target[name]
      return (...args: unknown[]) => {
        if (name === 'save') depth++
        if (name === 'restore') depth--
        for (const arg of args) if (typeof arg === 'number' && !Number.isFinite(arg)) problems.push(`${name}(${args.join(', ')})`)
        if (['arc', 'ellipse'].includes(name) && (args[2] as number) < 0) problems.push(`${name} with a negative radius`)
        if (name === 'measureText') return { width: String(args[0]).length * 20 }
        if (name.startsWith('create')) return { addColorStop: (at: number) => (at >= 0 && at <= 1) || problems.push(`addColorStop(${at})`) }
        return undefined
      }
    },
    set(_, name: string, value: unknown) {
      if (typeof value === 'number' && !Number.isFinite(value)) problems.push(`${name} = ${value}`)
      target[name] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { stage: { ctx, width, height, top: 90, bottom: 80, timeS: 1.5, calm: false }, problems, depth: () => depth }
}
