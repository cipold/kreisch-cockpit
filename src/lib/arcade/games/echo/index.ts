import icon from '~icons/fluent-emoji/parrot?raw'
import { COLORS } from '../../../ui/canvas'
import type { GameDefinition } from '../../types'
import { Echo } from './game'

/** The notes as they look in the game: on a field of 32 x 32, high and low ones with an arrow. */
const picture = (...notes: { x: number; y: number; length: number; color: string; up?: boolean }[]) =>
  `<svg width="32" height="32" viewBox="0 0 32 32">${notes
    .map(({ x, y, length, color, up }) => {
      const arrow = up === undefined ? '' : `<path fill="#070b1f" d="M${x + length / 2} ${up ? y + 2 : y + 8}l-3.5 ${up ? 5.5 : -5.5}h7z"/>`
      return `<rect x="${x}" y="${y}" width="${length}" height="10" rx="5" fill="${color}"/>${arrow}`
    })
    .join('')}</svg>`

export const echo: GameDefinition = {
  id: 'echo',
  title: 'Kreisch-Echo',
  short: 'Echo',
  icon,
  color: 'var(--long)',
  players: 'Reihum',
  goal: 'Schau dem Papagei zu und kreisch sein Muster nach!',
  controls: [
    { voice: 'short', text: 'bei einem Punkt', picture: picture({ x: 11, y: 11, length: 10, color: COLORS.gold }) },
    { voice: 'long', text: 'bei einem Balken', picture: picture({ x: 2, y: 11, length: 28, color: COLORS.gold }) },
    {
      voice: 'high',
      text: 'bei ▲ und tief bei ▼',
      picture: picture({ x: 1, y: 4, length: 17, color: COLORS.high, up: true }, { x: 14, y: 18, length: 17, color: COLORS.loud, up: false }),
    },
  ],
  unit: 'Muster',
  stars: [1, 4, 7],
  create: (context) => new Echo(context),
}
