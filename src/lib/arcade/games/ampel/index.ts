import icon from '~icons/fluent-emoji/vertical-traffic-light?raw'
import green from '~icons/fluent-emoji/green-circle?raw'
import red from '~icons/fluent-emoji/red-circle?raw'
import type { GameDefinition } from '../../types'
import { Race } from './race'

export const ampel: GameDefinition = {
  id: 'ampel',
  title: 'Ampel-Kreischen',
  short: 'Ampel',
  icon,
  color: 'var(--gold)',
  players: 'Alle zusammen',
  goal: 'Bei Grün kreischen alle, bei Rot ist es sofort still!',
  controls: [
    { voice: 'loud', text: 'bei Grün', picture: green },
    { voice: 'silent', text: 'bei Rot', picture: red },
  ],
  unit: 'Punkte',
  stars: [100, 470, 670],
  create: (context) => new Race(context),
}
