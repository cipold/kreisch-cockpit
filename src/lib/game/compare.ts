import type { CategoryKey } from './leaderboard'

export interface Comparison {
  from: number
  icon: string
  text: string
}

/** Playful comparisons, not biology lessons; sorted by the value they start at. */
const COMPARISONS: Record<CategoryKey, Comparison[]> = {
  loud: [
    { from: 0, icon: 'mouse-face', text: 'Leise wie ein Mäuschen' },
    { from: 80, icon: 'goose', text: 'Laut wie eine Gans' },
    { from: 90, icon: 'dog-face', text: 'Laut wie ein Hund' },
    { from: 98, icon: 'rooster', text: 'Laut wie ein Hahn' },
    { from: 105, icon: 'elephant', text: 'Laut wie ein Elefant' },
    { from: 112, icon: 'lion', text: 'Laut wie ein Löwe' },
  ],
  high: [
    { from: 0, icon: 'cow-face', text: 'Tief wie eine Kuh' },
    { from: 350, icon: 'owl', text: 'Hoch wie eine Eule' },
    { from: 550, icon: 'duck', text: 'Hoch wie eine Ente' },
    { from: 800, icon: 'parrot', text: 'Hoch wie ein Papagei' },
    { from: 1200, icon: 'front-facing-baby-chick', text: 'Hoch wie ein Küken' },
    { from: 1700, icon: 'cricket', text: 'Hoch wie eine Grille' },
    { from: 2300, icon: 'dolphin', text: 'Hoch wie ein Delfin' },
  ],
  long: [
    { from: 0, icon: 'frog', text: 'Kurz wie ein Froschhüpfer' },
    { from: 2, icon: 'leopard', text: 'Lang wie ein Gepardensprint' },
    { from: 5, icon: 'wolf', text: 'Lang wie ein Wolfsgeheul' },
    { from: 12, icon: 'chicken', text: 'Lang wie ein Hühnerflug' },
    { from: 20, icon: 'spouting-whale', text: 'Lang wie ein Walgesang' },
  ],
}

export function compare(key: CategoryKey, value: number): Comparison {
  return COMPARISONS[key].findLast(({ from }) => value >= from) ?? COMPARISONS[key][0]!
}
