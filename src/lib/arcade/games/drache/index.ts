import icon from '~icons/fluent-emoji/dragon-face?raw'
import dragonIcon from '~icons/fluent-emoji/dragon?raw'
import eyeIcon from '~icons/fluent-emoji/eye?raw'
import walkingIcon from '~icons/fluent-emoji/person-walking-facing-right?raw'
import type { GameDefinition } from '../../types'
import { Drache } from './game'

export const drache: GameDefinition = {
  id: 'drache',
  title: 'Drachen-Erschrecken',
  short: 'Drache',
  icon,
  color: 'var(--long)',
  players: 'Reihum',
  goal: 'Schleich dich an den Drachen heran und erschreck ihn!',
  controls: [
    { voice: 'silent', text: 'anschleichen', picture: walkingIcon },
    { voice: 'silent', text: 'bleiben, wenn das Auge aufgeht', picture: eyeIcon },
    { voice: 'scream', text: 'bei Grün, ganz nah fliehen beide', picture: dragonIcon },
  ],
  unit: 'Drachen',
  stars: [2, 7, 14],
  create: (context) => new Drache(context),
}
