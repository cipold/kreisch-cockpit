import { approach, clamp, mix, Particles } from '../../art'
import type { Stage } from '../../stage'
import type { GameContext, GameResult, Hud, RunningGame } from '../../types'
import type { VoiceInput } from '../../voice'
import { drawVulkan } from './picture'
import { ACTS, BANNER_AT, BEAT_S, COUNTDOWN_S, LANDMARKS, WAVES, type Wave } from './rules'

/** The breath ends as soon as the volcano is full of air, for a noisy group after the maximum. */
const AIR_FILL_S = 2
const AIR_LEAK_S = 1.4
const BREATH_MAX_S = 5
const CHEER_S = 1.4
const ERUPTION_S = 5.5
const RISE_S = 3.2
/** Shorter noise is a cough or a scream a little ahead of the start; neither is punished. */
const FORGIVEN_S = 0.25
/** A start up to here is perfectly together, at the later time the bonus is gone. */
const TOGETHER_S = 0.5
const LATE_S = 1.2
const TOGETHER_SHARE = 0.3
/** Strength of a scream without any air. */
const NO_AIR = 0.35
const WAVE_POINTS = 120
const ERUPTION_POINTS = 400
const PRESSURE_PER_WAVE = 0.25
const PRESSURE_LOSS = 0.006

export type Phase = 'breath' | 'countdown' | 'scream' | 'cheer' | 'eruption'

/**
 * Every wave: the volcano breathes in while it is quiet, counts down, and then everybody screams together.
 * Air from the quiet part makes the scream strong, so screaming all the time is not worth it.
 */
export class Vulkan implements RunningGame {
  result: GameResult | null = null
  phase: Phase = 'breath'
  phaseS = 0
  waveIndex = 0
  /** Air for the next scream, 0 to 1. */
  air = 0
  /** Level of the magma chamber, 0 to 1. */
  pressure = 0
  /** Lava in the vent; 1 reaches the ring. */
  column = 0
  /** Somebody is loud although the volcano breathes in: steam escapes. */
  leaking = false
  shake = 0
  /** Quality of the current wave, 0 to 1. */
  quality = 0
  /** Final height of the eruption, 0 to 1. */
  height = 0
  readonly sparks: Particles
  private points = 0
  private noisyS = 0
  private startedLoud = false
  private together: number | null = null
  private act = 0
  private cheerBanner = ''

  constructor(private readonly context: GameContext) {
    this.sparks = new Particles(context.random)
  }

  get wave(): Wave {
    return WAVES[this.waveIndex]!
  }

  /** Without a scream in the last wave there is only smoke. */
  get erupts(): boolean {
    return this.phase === 'eruption' && this.height >= 0.03
  }

  /** How far the lava has risen at the moment, 0 to 1. */
  get lavaHeight(): number {
    if (this.phase !== 'eruption') return 0
    return this.height * (1 - (1 - clamp(this.phaseS / RISE_S, 0, 1)) ** 2)
  }

  get hud(): Hud {
    const score = Math.round(this.points + ERUPTION_POINTS * this.lavaHeight)
    if (this.phase === 'eruption') return { score, progress: 1, hint: this.erupts ? 'Geschafft! Jetzt darf gejubelt werden.' : 'Er schläft noch.' }
    return { score, progress: this.waveIndex / WAVES.length, banner: { ...this.banner, at: BANNER_AT }, hint: this.hint }
  }

  private get banner(): NonNullable<Hud['banner']> {
    switch (this.phase) {
      case 'breath':
        return this.leaking ? { text: 'Psst!', tone: 'stop' } : { text: 'Einatmen', tone: 'info' }
      case 'countdown':
        return { text: String(3 - Math.min(2, Math.floor(this.phaseS / BEAT_S))), tone: 'info' }
      case 'scream':
        return { text: 'Kreischt!', tone: 'go' }
      default:
        return { text: this.cheerBanner, tone: 'info' }
    }
  }

  private get hint(): string {
    switch (this.phase) {
      case 'breath':
        return 'Ganz leise: Der Vulkan atmet ein.'
      case 'countdown':
        return 'Gleich alle zusammen!'
      case 'scream':
        return 'Bringt die Lava bis zum Ring!'
      default:
        return 'Pause für die Stimmen'
    }
  }

  update(dt: number, voice: VoiceInput): void {
    this.phaseS += dt
    this.sparks.update(dt)
    // The picture stays alive after the end.
    if (this.result) return
    this.noisyS = voice.noisy ? this.noisyS + dt : 0
    this.leaking = (this.phase === 'breath' || this.phase === 'countdown') && this.noisyS > FORGIVEN_S
    if (this.leaking) this.air = Math.max(0, this.air - dt / AIR_LEAK_S)
    if (this.phase !== 'scream') {
      this.pressure = Math.max(0, this.pressure - PRESSURE_LOSS * dt)
      this.column = approach(this.column, 0, 6, dt)
      this.shake = approach(this.shake, 0, 4, dt)
    }
    this[this.phase](dt, voice)
  }

  private enter(phase: Phase): void {
    this.phase = phase
    this.phaseS = 0
  }

  private breath(dt: number, voice: VoiceInput): void {
    if (!voice.noisy) this.air = Math.min(1, this.air + dt / AIR_FILL_S)
    if (this.air < 1 && this.phaseS < BREATH_MAX_S) return
    this.enter('countdown')
    this.context.sound('tick')
  }

  private countdown(dt: number): void {
    const beat = Math.floor(this.phaseS / BEAT_S)
    if (beat !== Math.floor((this.phaseS - dt) / BEAT_S) && beat < 3) this.context.sound('tick')
    if (this.phaseS < COUNTDOWN_S) return
    this.enter('scream')
    this.quality = 0
    this.together = null
    this.startedLoud = this.noisyS > FORGIVEN_S
  }

  private scream(dt: number, voice: VoiceInput): void {
    const { screamS, target } = this.wave
    const strength = mix(NO_AIR, 1, this.air)
    const power = voice.noisy ? Math.min(1, voice.loudness / target) : 0
    let gain = ((1 - TOGETHER_SHARE) * power * strength * dt) / screamS
    // Late voices make the sound swell slowly, so the time to a strong sound tells how well everybody started together.
    if (this.together === null && power >= 0.7) {
      this.together = this.startedLoud ? 0 : clamp((LATE_S - this.phaseS) / (LATE_S - TOGETHER_S), 0, 1)
      gain += TOGETHER_SHARE * this.together * strength
      if (this.together > 0.6) this.sparks.burst(0, 0, 40, { speed: 700, spread: 1.4, gravity: 900, lifeS: 1.1, size: 11 })
    }
    gain = Math.min(gain, 1 - this.quality)
    this.quality += gain
    this.pressure = Math.min(1, this.pressure + gain * PRESSURE_PER_WAVE)
    const last = this.waveIndex === WAVES.length - 1
    if (!last) this.points += gain * WAVE_POINTS
    this.column = approach(this.column, power * strength, 12, dt)
    this.shake = approach(this.shake, power * strength * mix(0.4, 1, this.waveIndex / (WAVES.length - 1)), 8, dt)
    if (this.context.random() < this.column * dt * 40) {
      this.sparks.burst(0, 0, 1 + this.act, { speed: 260 + 420 * this.column * this.wave.ring, spread: 1, gravity: 800, lifeS: 1.1 })
    }
    if (this.phaseS < screamS) return
    if (last) return this.erupt()
    this.cheerBanner = this.cheerText()
    this.enter('cheer')
    this.context.sound('point')
  }

  private cheerText(): string {
    const act = ACTS.filter((from) => this.pressure >= from).length
    const reached = act > this.act
    this.act = Math.max(this.act, act)
    if (this.waveIndex === WAVES.length - 2) return 'Finale!'
    if (reached) return act === 1 ? 'Er raucht!' : 'Es brodelt!'
    if (this.quality < 0.15) return 'Noch lauter!'
    if ((this.together ?? 0) > 0.8) return 'Super!'
    return 'Weiter so!'
  }

  /** The shared pause after a scream. */
  private cheer(): void {
    if (this.phaseS < CHEER_S) return
    this.waveIndex++
    this.air = 0
    this.enter('breath')
  }

  private erupt(): void {
    this.height = clamp(this.quality * mix(0.5, 1, this.pressure), 0, 1)
    this.enter('eruption')
    if (!this.erupts) return
    this.shake = 1
    this.context.sound('crash')
    this.sparks.burst(0, 0, 160, { speed: 1100, spread: 1.8, gravity: 700, lifeS: 2, size: 14 })
  }

  private eruption(): void {
    this.shake = Math.max(this.shake, this.erupts ? 0.6 * (1 - this.phaseS / ERUPTION_S) : 0)
    if (this.phaseS < ERUPTION_S) return
    const landmark = LANDMARKS.findLast(({ height }) => this.height >= height)
    const small = this.points > 0 ? 'Der Vulkan hat Funken gespuckt! Er will noch mehr.' : 'Der Vulkan schläft noch. Weckt ihn mit Kreischen!'
    this.result = { score: this.hud.score, text: landmark?.text ?? small }
  }

  draw(stage: Stage): void {
    drawVulkan(stage, this)
  }
}
