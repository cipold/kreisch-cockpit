import { COLORS } from '../../../ui/canvas'
import { approach, mix, Particles } from '../../art'
import type { GameContext, GameResult, Hud, RunningGame } from '../../types'
import type { Stage } from '../../stage'
import type { VoiceInput } from '../../voice'
import { drawGame } from './picture'

/** All of them look angry or creepy; a friendly ghost or dinosaur would pass for an animal that wants silence. */
export const MONSTERS = ['ogre', 'goblin', 'skull', 'devil', 'grump', 'troll'] as const
export const ANIMALS = ['rabbit', 'chick', 'koala', 'dog', 'panda', 'hamster', 'hedgehog', 'unicorn'] as const
export type Look = (typeof MONSTERS)[number] | (typeof ANIMALS)[number] | 'dragon'

export interface Figure {
  look: Look
  bad: boolean
  /** The large monster at the end. */
  boss: boolean
  /** What it hides in at first. */
  disguise: 'gift' | 'cloud' | null
}

/**
 * `pause`: nobody is there. `disguised`: hidden in a gift or a cloud. `pop`: jumps out, does not count yet. `active`: scream or be silent.
 * The others show how it ended: monster chased away, monster stole a cookie, animal happy, animal frightened.
 */
export type Phase = 'pause' | 'disguised' | 'pop' | 'active' | 'chased' | 'stolen' | 'happy' | 'frightened'

const HEARTS = 3
const ANIMAL_POINTS = 20
const MONSTER_POINTS = 100
const BOSS_POINTS = 200

export const POP_S = 0.25
/** The next figure waits until it was silent for this long, so that the last scream never frightens an animal. */
const QUIET_S = 0.4
/** But not forever: the game has to end, even in a noisy room. */
const QUIET_LIMIT_S = 3
const PAUSE_S = 0.5
const DISGUISE_S = 1
/**
 * Noise of this length frightens an animal. The voice reports silence 0.3 to 0.5 s late, in an echoing room 0.75 s:
 * a scream that ended in time, a cough or a falling chair must not cost a heart.
 */
const FRIGHT_S = 0.8
/** Longer than the sounds played at their start: the voice is deaf meanwhile and would look like silence. */
export const END_S = { chased: 0.9, stolen: 1.4, happy: 1, frightened: 1.4 }

const shuffled = <T>(items: readonly T[], random: () => number): T[] => {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/** B is a monster, G an animal. Every game has the same number of both; the traps with three in a row come late. */
export function createFigures(random: () => number): Figure[] {
  const order = ['BGB', ...shuffled(['GB', 'GBB'], random), ...shuffled(['GGGB', 'GBBB'], random)].join('')
  const hidden = shuffled(
    Array.from({ length: order.length - 6 }, (_, i) => i + 5),
    random,
  ).slice(0, 4)
  const looks: Record<string, Look[]> = { B: [], G: [] }
  return [...order].map((kind, i) => {
    const bad = kind === 'B'
    if (looks[kind]!.length === 0) looks[kind] = shuffled<Look>(bad ? MONSTERS : ANIMALS, random)
    const look = looks[kind]!.pop()!
    const boss = i === order.length - 1
    return { look: boss ? 'dragon' : look, bad, boss, disguise: hidden.includes(i) ? (random() < 0.5 ? 'gift' : 'cloud') : null }
  })
}

export class MonsterGame implements RunningGame {
  result: GameResult | null = null
  readonly figures: Figure[]
  index = 0
  phase: Phase = 'pause'
  /** Time in the current phase. */
  phaseS = 0
  /** Remaining life of the monster, 1 to 0. */
  life = 1
  /** How frightened the animal is, 0 to 1. */
  fright = 0
  /** Loudness of the group, smoothed for the picture. */
  power = 0
  /** Points of the last figure, for the picture. */
  gained = 0
  /** In the units of the scene, see picture.ts. */
  readonly particles: Particles
  private score = 0
  private hearts = HEARTS
  private chased = 0
  private happy = 0
  private quietS = 0

  constructor(private readonly context: GameContext) {
    this.figures = createFigures(context.random)
    this.particles = new Particles(context.random)
  }

  get figure(): Figure {
    return this.figures[this.index]!
  }

  /** The game waits for silence. */
  get waiting(): boolean {
    return (this.phase === 'pause' || this.phase === 'disguised') && this.phaseS > 0.3 && this.quietS === 0
  }

  /** 0 for the first figure, 1 for the last. */
  private get pace(): number {
    return this.index / (this.figures.length - 1)
  }

  /** Time to chase the monster away. */
  get limitS(): number {
    return this.figure.boss ? 8 : mix(6, 4.5, this.pace)
  }

  /** Time to recognize the animal and to become silent. */
  get graceS(): number {
    return mix(1.4, 1.1, this.pace)
  }

  /** Time until the animal is happy. */
  get visitS(): number {
    return this.graceS + mix(2, 1.6, this.pace)
  }

  /** What the monster is worth right now. */
  get prize(): number {
    const share = 1 - 0.9 * Math.min(1, this.phaseS / this.limitS)
    return 5 * Math.round((share * (this.figure.boss ? BOSS_POINTS : MONSTER_POINTS)) / 5)
  }

  get hud(): Hud {
    const done = this.result ? 1 : this.index / this.figures.length
    return { score: this.score, hearts: { left: this.hearts, max: HEARTS }, progress: done, hint: this.hint }
  }

  /** Always there: the picture would jump if the line came and went. */
  private get hint(): string {
    if (this.waiting) return 'Psst! Erst still werden …'
    switch (this.phase) {
      case 'pause':
        return 'Wer kommt jetzt?'
      case 'disguised':
        return 'Wer steckt da drin?'
      case 'chased':
        return 'Verjagt!'
      case 'stolen':
        return 'Keks geklaut! Kreischt schneller!'
      case 'happy':
        return 'Das Tier ist glücklich!'
      case 'frightened':
        return 'Oh, das Tier hat sich erschreckt!'
      default:
        if (this.figure.boss) return 'Das Riesenmonster! Kreischt!'
        return this.figure.bad ? 'Ein Monster! Kreischt!' : 'Ein liebes Tier! Psst!'
    }
  }

  update(dt: number, voice: VoiceInput): void {
    this.particles.update(dt)
    this.power = approach(this.power, voice.noisy ? 0.3 + 0.7 * voice.loudness : 0, 14, dt)
    if (this.result) return
    this.phaseS += dt
    switch (this.phase) {
      case 'pause':
        if (this.calmedDown(dt, voice, PAUSE_S)) this.enter(this.figure.disguise ? 'disguised' : 'pop')
        break
      case 'disguised':
        if (this.calmedDown(dt, voice, DISGUISE_S)) this.enter('pop')
        break
      case 'pop':
        if (this.phaseS >= POP_S) this.enter('active')
        break
      case 'active':
        if (this.figure.bad) this.fight(dt, voice)
        else this.visit(dt, voice)
        break
      default:
        if (this.phaseS >= END_S[this.phase]) this.next()
    }
  }

  draw(stage: Stage): void {
    drawGame(stage, this)
  }

  private enter(phase: Phase): void {
    this.phase = phase
    this.phaseS = this.quietS = 0
  }

  private calmedDown(dt: number, voice: VoiceInput, minS: number): boolean {
    this.quietS = voice.noisy ? 0 : this.quietS + dt
    return this.phaseS >= QUIET_LIMIT_S || (this.phaseS >= minS && this.quietS >= QUIET_S)
  }

  private fight(dt: number, voice: VoiceInput): void {
    if (voice.noisy) {
      // Seconds of the loudest possible scream; a quiet group needs about twice as long.
      const strength = this.figure.boss ? 2.4 : mix(1.1, 1.4, this.pace)
      this.life = Math.max(0, this.life - ((0.2 + 0.8 * voice.loudness ** 1.5) * dt) / strength)
      if (this.context.random() < 25 * voice.loudness * dt) this.particles.burst(0, 0, 2, { speed: 700, lifeS: 0.6 })
    }
    if (this.life === 0) {
      this.gained = this.prize
      this.score += this.gained
      this.chased++
      this.particles.burst(0, 0, this.figure.boss ? 120 : 50, { speed: 900, size: 16, lifeS: 1 })
      this.context.sound('point')
      this.enter('chased')
    } else if (this.phaseS >= this.limitS) this.enter('stolen')
  }

  private visit(dt: number, voice: VoiceInput): void {
    if (this.phaseS >= this.graceS) this.fright = Math.max(0, this.fright + ((voice.noisy ? 1 : -1) * dt) / FRIGHT_S)
    if (this.fright >= 1) {
      this.hearts--
      this.enter('frightened')
    } else if (this.phaseS >= this.visitS) {
      this.gained = ANIMAL_POINTS
      this.score += this.gained
      this.happy++
      this.particles.burst(0, 0, 30, { colors: [COLORS.high, COLORS.gold, COLORS.long], speed: 500, size: 12 })
      this.context.sound('point')
      this.enter('happy')
    }
  }

  private next(): void {
    if (this.hearts === 0 || this.index === this.figures.length - 1) {
      this.result = { score: this.score, text: `${this.chased} Monster verjagt, ${this.happy} ${this.happy === 1 ? 'Tier' : 'Tiere'} glücklich!` }
      return
    }
    this.index++
    this.life = 1
    this.fright = 0
    this.enter('pause')
  }
}
