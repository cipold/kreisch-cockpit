import { approach, Particles } from '../../art'
import { COLORS } from '../../../ui/canvas'
import type { Stage } from '../../stage'
import { DEAF_TAIL_S, type GameContext, type GameResult, type Hud, type RunningGame } from '../../types'
import { pitchPosition, type VoiceInput } from '../../voice'
import { drawEcho } from './draw'
import { createPattern, heightOf, judge, lengthLimit, LEVELS, type Note, type Scream, type Verdict } from './pattern'

export type Phase = 'next' | 'demo' | 'turn' | 'good' | 'bad'

export const SHORT_S = 0.25
export const LONG_S = 0.8
const DEMO_PAUSE_S = 0.2
/** The parrot takes a breath, so that everybody looks at it. */
const DEMO_START_S = 0.3
const DEMO_TAIL_S = DEAF_TAIL_S + 0.05
/** Clearly different, and pleasant from every loudspeaker. */
export const NOTE_HZ = { low: 350, middle: 560, high: 900 }
/** Nobody reacts this fast: the child started while the voice was still deaf, so the beginning is missing. */
const EARLY_S = 0.35

const NEXT_S = 2
const GOOD_S = 1.1
const BAD_S = 1.5
export const HEARTS = 2
const ATTEMPTS = 2
/** Longest break before the first scream and between two of them. */
const WAIT_S = 8
const WARNING_S = 4
/** Shorter breaks belong to the scream. */
const DROPOUT_S = 0.2
/** The voice notices the end of a scream this late. */
const VOICE_HOLD_S = 0.13
const BLIP_S = 0.1
/** Until then the voice still reports the pitch of the previous scream. */
const PITCH_DELAY_S = 0.12
/** Between the parrot and the child, so that the pattern stays visible. */
const GO_AT = 0.5
const ENDLESS_S = 4

const CORRECTION: Record<Verdict | 'silent' | 'early', string> = {
  ok: '',
  longer: 'Fast! Länger!',
  shorter: 'Fast! Kürzer!',
  higher: 'Fast! Höher!',
  lower: 'Fast! Tiefer!',
  silent: 'Trau dich!',
  early: 'Erst der Papagei!',
}

const HINT: Record<Phase, string> = {
  next: 'Der Papagei macht es gleich vor.',
  demo: 'Schau und hör dem Papagei zu!',
  turn: 'Du bist dran: Kreisch es nach!',
  good: 'Super nachgekreischt!',
  bad: 'Der Papagei zeigt es noch einmal.',
}

export interface OwnNote extends Scream {
  height: number
  verdict: Verdict
}

export class Echo implements RunningGame {
  result: GameResult | null = null
  phase: Phase = 'next'
  phaseS = 0
  pattern: Note[]
  /** The finished screams of this attempt; the last one may be wrong. */
  own: OwnNote[] = []
  /** The scream that is still growing. */
  current: OwnNote | null = null
  /** Which note the parrot sings and for how long; null between two notes. */
  demo: { index: number; lengthS: number } | null = null
  /** How many notes the parrot has started. */
  demoStarted = 0
  /** 0 to 1, follows whose turn it is: the parrot or the child. */
  parrotLight = 0
  childLight = 0
  readonly sparks: Particles
  private hearts = HEARTS
  private score = 0
  private attempt = 1
  private turns = 1
  private problem: Verdict | 'silent' | 'early' = 'ok'
  /** This child has already lost a heart; it never loses a second one. */
  private paid = false
  private early = false
  private waitS = 0
  private octaves: number[] = []
  /** The voice was screaming in the last step. */
  private heard = false

  constructor(private readonly context: GameContext) {
    this.sparks = new Particles(context.random)
    this.pattern = createPattern(LEVELS[0]!, context.random)
    context.sound('next')
  }

  get hud(): Hud {
    const waitLeftS = WAIT_S - this.waitS
    const retry = this.hearts > 0 && this.attempt < ATTEMPTS
    return {
      score: this.score,
      hearts: { left: this.hearts, max: HEARTS },
      progress: this.score / LEVELS.length,
      timeS: this.phase === 'turn' && waitLeftS <= WARNING_S ? waitLeftS : undefined,
      banner: this.banner,
      hint: this.phase === 'bad' && !retry ? 'Gut probiert!' : HINT[this.phase],
    }
  }

  private get banner(): Hud['banner'] {
    if (this.phase === 'next') return { text: this.turns === 1 ? 'Erstes Kind!' : 'Nächstes Kind!', tone: 'next' }
    if (this.phase === 'turn' && this.phaseS < 0.7 && this.own.length === 0 && !this.current) return { text: 'Kreisch!', tone: 'go', at: GO_AT }
    // Over the parrot, which sings again anyway; the own screams stay visible.
    if (this.phase === 'bad') return { text: CORRECTION[this.problem], tone: 'info' }
    return undefined
  }

  update(dt: number, voice: VoiceInput): void {
    this.sparks.update(dt)
    this.parrotLight = approach(this.parrotLight, this.phase === 'demo' ? 1 : 0, 10, dt)
    this.childLight = approach(this.childLight, this.phase === 'demo' ? 0 : 1, 10, dt)
    if (this.result) return
    this.phaseS += dt
    if (this.phase === 'next' && this.phaseS >= NEXT_S) this.enter('demo')
    else if (this.phase === 'demo') this.updateDemo()
    else if (this.phase === 'turn') this.updateTurn(dt, voice)
    else if (this.phase === 'good' && this.phaseS >= GOOD_S) this.afterGood()
    else if (this.phase === 'bad' && this.phaseS >= BAD_S) this.afterBad()
  }

  draw(stage: Stage): void {
    drawEcho(stage, this)
  }

  private enter(phase: Phase): void {
    this.phase = phase
    this.phaseS = 0
    this.demo = null
    if (phase === 'next' || phase === 'demo') {
      this.own = []
      this.current = null
      this.demoStarted = 0
    }
    if (phase === 'turn') {
      this.waitS = 0
      this.early = false
    }
  }

  private updateDemo(): void {
    this.demo = null
    let startS = DEMO_START_S
    for (const [index, { long, high }] of this.pattern.entries()) {
      const lengthS = long ? LONG_S : SHORT_S
      if (this.phaseS >= startS && this.phaseS < startS + lengthS) {
        this.demo = { index, lengthS: this.phaseS - startS }
        if (index === this.demoStarted) {
          this.demoStarted++
          this.context.note(pitchPosition(NOTE_HZ[high === null ? 'middle' : high ? 'high' : 'low']), lengthS)
        }
      }
      startS += lengthS + DEMO_PAUSE_S
    }
    if (this.phaseS >= startS - DEMO_PAUSE_S + DEMO_TAIL_S) this.enter('turn')
  }

  private updateTurn(dt: number, voice: VoiceInput): void {
    if (voice.screaming) return this.updateScream(dt, voice)
    if (this.current && this.heard) {
      // The voice notices the end late; the silence so far does not belong to the scream.
      this.current.lengthS -= voice.silentS
      this.heard = false
    }
    if (this.current && voice.silentS >= DROPOUT_S) this.finishScream()
    if (this.phase !== 'turn' || this.current) return
    this.waitS += dt
    if (this.waitS >= WAIT_S) this.fail('silent')
  }

  private updateScream(dt: number, voice: VoiceInput): void {
    if (!this.current) {
      this.octaves = []
      if (this.phaseS < EARLY_S) this.early = true
      // The voice needs a moment to recognize a scream; that moment counts.
      this.current = { lengthS: Math.min(voice.screamS, 0.2) - dt, octave: 0, height: 0, verdict: 'ok' }
    }
    this.heard = true
    this.waitS = 0
    if (voice.hz !== null && voice.screamS >= PITCH_DELAY_S) this.octaves.push(Math.log2(voice.hz))
    const { current, own, pattern } = this
    current.lengthS += dt
    const octave = this.octaves.toSorted((a, b) => a - b)[Math.floor(this.octaves.length / 2)]
    current.octave = octave ?? 9
    current.height = heightOf(pattern, own, octave ?? null)
    current.verdict = judge(pattern, own, current)
    const note = pattern[own.length]!
    const longestS = note.long ? ENDLESS_S : lengthLimit(pattern, own, note) + VOICE_HOLD_S
    if (current.lengthS > longestS) this.fail('shorter')
  }

  private finishScream(): void {
    const scream = this.current!
    this.current = null
    if (scream.lengthS < BLIP_S) return
    scream.verdict = judge(this.pattern, this.own, scream)
    if (scream.verdict !== 'ok') {
      this.current = scream
      return this.fail(scream.verdict)
    }
    this.own.push(scream)
    if (this.own.length < this.pattern.length) return
    this.score++
    this.context.sound('point')
    this.sparks.burst(0, 0, 70, { colors: [COLORS.gold, COLORS.long, COLORS.high, COLORS.loud], speed: 620, size: 13, lifeS: 1.3, gravity: 500 })
    this.enter('good')
  }

  private fail(problem: Verdict | 'silent'): void {
    // The first false start is free: the microphone missed something, not the child.
    const free = this.early && this.attempt === 1
    this.problem = free ? 'early' : problem
    if (this.current && problem !== 'silent') {
      this.own.push({ ...this.current, verdict: problem })
      this.current = null
    }
    if (!free && !this.paid) {
      this.hearts--
      this.paid = true
    }
    this.enter('bad')
  }

  private afterGood(): void {
    if (this.score === LEVELS.length) this.result = { score: this.score, text: 'Alle Muster geschafft! Der Papagei staunt.' }
    else this.nextChild()
  }

  private afterBad(): void {
    if (this.hearts === 0) {
      this.result = { score: this.score, text: this.score > 0 ? 'Toll nachgekreischt!' : 'Der Papagei übt gern noch einmal mit euch.' }
    } else if (this.attempt < ATTEMPTS) {
      this.attempt++
      this.enter('demo')
    } else this.nextChild()
  }

  private nextChild(): void {
    this.attempt = 1
    this.paid = false
    this.turns++
    this.pattern = createPattern(LEVELS[this.score]!, this.context.random)
    this.context.sound('next')
    this.enter('next')
  }
}
