import icon from '~icons/fluent-emoji/full-moon?raw'
import parachute from '~icons/fluent-emoji/parachute?raw'
import rocket from '~icons/fluent-emoji/rocket?raw'
import type { Stage } from '../../stage'
import type { GameDefinition, RunningGame } from '../../types'
import { Landing } from './simulation'
import { drawLanding } from './view'

/** The rocket of the icon flies to the upper right; turned to the left it goes straight up. */
const upright = rocket.replace(/(<svg[^>]*>)(.*)(<\/svg>)/s, '$1<g transform="rotate(-45 16 16)">$2</g>$3')

/** Fly from platform to platform: a scream is the thrust, its pitch tilts the rocket, and only a soft and upright landing counts. */
export class Landung extends Landing implements RunningGame {
  draw(stage: Stage): void {
    drawLanding(stage, this)
  }
}

export const landung: GameDefinition = {
  id: 'landung',
  title: 'Kreisch-Landung',
  short: 'Landung',
  icon,
  color: 'var(--loud)',
  players: 'Reihum',
  goal: 'Flieg zur Fahne und lande ganz sanft!',
  controls: [
    { voice: 'scream', text: 'fliegen und bremsen', picture: upright },
    { voice: 'high', text: 'nach rechts, tief nach links', picture: rocket },
    { voice: 'silent', text: 'langsam sinken', picture: parachute },
  ],
  unit: 'Landungen',
  stars: [1, 6, 7],
  create: (context) => new Landung(context),
}
