import type { Stage } from './stage'
import type { VoiceInput } from './voice'

/** Length of the sounds in seconds. */
export const SOUND_S = { tick: 0.18, go: 0.3, point: 0.3, next: 0.5, crash: 0.8, lose: 0.6, win: 1.6 }
/** The voice stays deaf this long after a sound: rooms echo, and wireless loudspeakers play late. */
export const DEAF_TAIL_S = 0.45

export type SoundName = keyof typeof SOUND_S

/** Everything a game gets from outside. Games use nothing else that is random or depends on the time. */
export interface GameContext {
  /** 0 (inclusive) to 1 (exclusive); the same seed gives the same game. */
  random: () => number
  /** Best result so far on this device, null without one. */
  best: number | null
  /**
   * Plays a sound. The microphone hears the loudspeakers, so the voice is deaf while it plays and DEAF_TAIL_S longer.
   * Only use it in moments in which nobody steers: between turns, before the start of a section, at the end.
   */
  sound: (name: SoundName) => void
  /** Plays a tone; position 0 (low) to 1 (high) as in VoiceInput.pitch. The voice is deaf meanwhile. */
  note: (position: number, durationS: number) => void
}

/** Shown by the frame around the game, so that all games look the same. Undefined parts are hidden. */
export interface Hud {
  /** Current score, formatted by the definition of the game. */
  score: number
  hearts?: { left: number; max: number }
  /** Remaining time in seconds. */
  timeS?: number
  /** Way to the goal, 0 to 1. */
  progress?: number
  /** Large call in the middle, at most four short words. `go`: scream now, `stop`: quiet, `next`: somebody else's turn, `info`: anything else, also praise. */
  banner?: {
    text: string
    tone: 'go' | 'stop' | 'next' | 'info'
    /** Height of its middle, 0 (top) to 1 (bottom) of the screen, if it would cover something important at the usual 0.34. */
    at?: number
  }
  /** Small line at the bottom, only while it helps. */
  hint?: string
}

/** A running game: a simulation without any browser, and a picture of it. */
export interface RunningGame {
  /** Advances by dt seconds (always STEP_S). */
  update(dt: number, voice: VoiceInput): void
  /** Draws the current state. Must not change it. */
  draw(stage: Stage): void
  readonly hud: Hud
  /** Set as soon as the game is over; the frame then shows the result after a short moment. */
  readonly result: GameResult | null
}

export interface GameResult {
  score: number
  /** One short, friendly sentence about what happened. */
  text: string
}

export interface GameDefinition {
  id: string
  title: string
  /** One word for the menu. */
  short: string
  /** SVG of the icon: import x from '~icons/fluent-emoji/x?raw'. */
  icon: string
  /** One of the colors of the app. */
  color: string
  /** Who plays: one child after the other, a team or everybody at once. */
  players: 'Reihum' | 'Im Team' | 'Alle zusammen'
  /** What it is about, in one short sentence. */
  goal: string
  /** How to steer: two or three pairs, e.g. { voice: 'high', text: 'steigen', picture }. The picture (SVG like the icon) shows what happens,
   *  so that children understand it without reading. */
  controls: { voice: 'loud' | 'quiet' | 'silent' | 'high' | 'low' | 'long' | 'short' | 'scream'; text: string; picture?: string }[]
  /** Unit after the score, e.g. "Meter" or "Sterne". */
  unit: string
  /** Scores for one, two and three stars; the first one is reachable for everybody. */
  stars: [number, number, number]
  create(context: GameContext): RunningGame
}

/** The simulation always advances in these steps. */
export const STEP_S = 1 / 60
