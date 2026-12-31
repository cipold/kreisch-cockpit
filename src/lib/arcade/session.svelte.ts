import { HOP_SIZE, StreamAnalyzer } from '../analysis/analyzer'
import { audioContext } from '../audio/context'
import { microphoneError, openMicrophone, type Microphone } from '../audio/microphone'
import { game } from '../game/game.svelte'
import { GAMES } from './games'
import { bestOf, saveBest } from './records'
import { Sounds } from './sound'
import type { GameDefinition, GameResult } from './types'
import { Voice } from './voice'

export type Phase =
  | { name: 'opening' }
  | { name: 'menu' }
  | { name: 'intro'; definition: GameDefinition }
  | { name: 'countdown'; definition: GameDefinition; count: number }
  | { name: 'playing'; definition: GameDefinition }
  | { name: 'result'; definition: GameDefinition; result: GameResult; record: boolean }

const COUNTDOWN = 3
const SILENT_MICROPHONE_MS = 500
const LOST_MICROPHONE_MS = 4000

/** The microphone stays open from the menu to the last result, so that everything can be chosen by screaming. */
export class ArcadeSession {
  phase = $state.raw<Phase>({ name: 'opening' })
  readonly voice = new Voice(game.settings)
  readonly sounds = new Sounds()
  private microphone: Microphone | null = null
  private stopKeyboard: (() => void) | null = null
  private closed = false
  private heardAt = 0
  private watch: ReturnType<typeof setInterval> | undefined
  private timer: ReturnType<typeof setTimeout> | undefined

  async open(): Promise<void> {
    if (import.meta.env.DEV) {
      const { startKeyboardVoice } = await import('./keyboard-voice')
      this.stopKeyboard = startKeyboardVoice(this.voice, this.sounds)
      if (this.stopKeyboard) return this.enter()
    }
    try {
      let analyzer: StreamAnalyzer | null = null
      const microphone = await openMicrophone(
        (samples) => {
          analyzer ??= new StreamAnalyzer(microphone.sampleRate, game.settings)
          this.heardAt = performance.now()
          const frameS = HOP_SIZE / microphone.sampleRate
          analyzer.push(samples, (frame) => (this.sounds.playing ? this.voice.mute(frameS) : this.voice.push(frame, frameS)))
        },
        () => this.leave('Das Mikrofon wurde getrennt. Bitte wieder anschließen und noch einmal starten.'),
      )
      if (this.closed) return microphone.close()
      this.microphone = microphone
      this.heardAt = performance.now()
      this.watch = setInterval(this.checkMicrophone, SILENT_MICROPHONE_MS)
      this.enter()
    } catch (error) {
      console.error(error)
      if (!this.closed) this.leave(microphoneError(error))
    }
  }

  /** A call or another app may stop the audio without a word; then nobody screams any more, although the last sound was a scream. */
  private checkMicrophone = (): void => {
    const missingMs = performance.now() - this.heardAt
    if (missingMs < SILENT_MICROPHONE_MS) return
    this.voice.mute(SILENT_MICROPHONE_MS / 1000)
    if (document.hidden) this.heardAt = performance.now() - SILENT_MICROPHONE_MS
    else if (missingMs > LOST_MICROPHONE_MS) this.leave('Das Mikrofon ist nicht mehr zu hören. Bitte noch einmal starten.')
    else void audioContext()
  }

  /** In development ?spiel=<id> opens a game directly. */
  private enter(): void {
    const id = import.meta.env.DEV ? new URLSearchParams(location.search).get('spiel') : null
    const definition = GAMES.find((candidate) => candidate.id === id)
    this.phase = definition ? { name: 'intro', definition } : { name: 'menu' }
  }

  menu = (): void => {
    clearTimeout(this.timer)
    this.phase = { name: 'menu' }
  }

  choose = (definition: GameDefinition): void => {
    this.phase = { name: 'intro', definition }
  }

  start = (definition: GameDefinition): void => {
    const count = (left: number) => {
      if (left === 0) return void (this.phase = { name: 'playing', definition })
      this.phase = { name: 'countdown', definition, count: left }
      this.sounds.play('tick')
      this.timer = setTimeout(() => count(left - 1), 1000)
    }
    clearTimeout(this.timer)
    count(COUNTDOWN)
  }

  finish = (definition: GameDefinition, result: GameResult): void => {
    const enough = result.score >= definition.stars[0]
    const first = bestOf(definition.id) === null
    // The very first result is always the best one; that alone is nothing to celebrate.
    const record = saveBest(definition.id, result.score) && (enough || !first)
    this.sounds.play(record || enough ? 'win' : 'lose')
    this.phase = { name: 'result', definition, result, record }
  }

  best = bestOf

  leave = (message: string | null = null): void => {
    game.message = message
    game.screen = { name: 'home' }
  }

  close(): void {
    this.closed = true
    clearTimeout(this.timer)
    clearInterval(this.watch)
    this.stopKeyboard?.()
    this.microphone?.close()
  }
}
