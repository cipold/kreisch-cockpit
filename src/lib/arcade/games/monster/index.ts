import icon from '~icons/fluent-emoji/ogre?raw'
import rabbit from '~icons/fluent-emoji/rabbit-face?raw'
import devil from '~icons/fluent-emoji/angry-face-with-horns?raw'
import type { GameDefinition } from '../../types'
import { MonsterGame } from './simulation'

export const monster: GameDefinition = {
  id: 'monster',
  title: 'Monster-Alarm',
  short: 'Monster',
  icon,
  color: 'var(--high)',
  players: 'Alle zusammen',
  goal: 'Schreit die Monster weg, aber erschreckt die lieben Tiere nicht!',
  controls: [
    { voice: 'loud', text: 'verjagt die Monster', picture: devil },
    { voice: 'silent', text: 'wenn ein liebes Tier kommt', picture: rabbit },
  ],
  unit: 'Punkte',
  stars: [250, 620, 820],
  create: (context) => new MonsterGame(context),
}
