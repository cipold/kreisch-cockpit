import { animate } from '../ui/canvas'
import { Chooser } from './chooser'
import type { VoiceInput } from './voice'

const CONFUSED_S = 1.2

/** A Chooser whose state can be shown. Call run() in $effect. */
export class ScreamChoice {
  selected = $state<number | null>(null)
  armed = $state(false)
  confirmation = $state(0)
  pitch = $state(0.5)
  screaming = $state(false)
  /** The second scream was too short. */
  tooShort = $state(false)
  /** It is loud for a while, but nobody can be understood: laughter, or several children at once. */
  confused = $state(false)
  private unclearS = 0
  private readonly chooser: Chooser

  constructor(count: number) {
    this.chooser = new Chooser(count)
  }

  run(voice: VoiceInput, onchoose: (item: number) => void): () => void {
    return animate((elapsedS) => {
      const { chooser } = this
      if (chooser.chosen !== null) return
      chooser.update(elapsedS, voice)
      this.selected = chooser.selected
      this.armed = chooser.armed
      this.confirmation = chooser.confirmation
      this.tooShort = chooser.tooShort
      this.pitch = voice.pitch
      this.screaming = voice.screaming && chooser.ready
      this.unclearS = voice.noisy && !voice.steady ? this.unclearS + elapsedS : 0
      this.confused = this.unclearS > CONFUSED_S
      if (chooser.chosen !== null) onchoose(chooser.chosen)
    })
  }

  /** Arrow keys move, so the menu also works without a voice; Enter and taps are ordinary buttons. */
  step(by: number): void {
    this.chooser.select((this.selected ?? (by > 0 ? -1 : this.chooser.count)) + by)
  }
}
