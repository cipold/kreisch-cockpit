import icon from '~icons/fluent-emoji/volcano?raw'
import type { GameDefinition } from '../../types'
import { breathesIn, reachesRing, screams } from './controls'
import { Vulkan } from './game'

export const vulkan: GameDefinition = {
  id: 'vulkan',
  title: 'Kreisch-Vulkan',
  short: 'Vulkan',
  icon,
  color: 'var(--hot)',
  players: 'Alle zusammen',
  goal: 'Bringt den Vulkan gemeinsam zum Ausbruch!',
  controls: [
    { voice: 'silent', text: 'Luft holen, wenn er einatmet', picture: breathesIn },
    { voice: 'scream', text: 'nach 3, 2, 1 alle zusammen', picture: screams },
    { voice: 'loud', text: 'bis die Lava den Ring erreicht', picture: reachesRing },
  ],
  unit: 'Punkte',
  stars: [150, 480, 800],
  create: (context) => new Vulkan(context),
}
