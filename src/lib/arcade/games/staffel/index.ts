import frog from '~icons/fluent-emoji/frog?raw'
import icon from '~icons/fluent-emoji/rocket?raw'
import type { GameContext, GameDefinition, RunningGame } from '../../types'
import type { Stage } from '../../stage'
import { drawGame } from './picture'
import { Simulation } from './simulation'

/** A relay: every scream has air for a few seconds, a quick change to the next child refills it and gives a boost. */
export class Staffel extends Simulation implements RunningGame {
  draw(stage: Stage): void {
    drawGame(stage, this)
  }
}

export const staffel: GameDefinition = {
  id: 'staffel',
  title: 'Kreisch-Staffel',
  short: 'Staffel',
  icon,
  color: 'var(--loud)',
  players: 'Im Team',
  goal: 'Haltet die Rakete gemeinsam in der Luft!',
  controls: [
    { voice: 'scream', text: 'und die Rakete fliegt', picture: icon },
    { voice: 'short', text: 'Pause, nächstes Kind!', picture: frog },
  ],
  unit: 'Meter',
  stars: [100, 475, 760],
  create: (context: GameContext) => new Staffel(context),
}
