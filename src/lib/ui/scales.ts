import { CATEGORIES } from '../game/leaderboard'
import { COLORS } from './canvas'
import type { GaugeScale } from './gauge'

export const LEVEL_SCALE: GaugeScale = {
  min: 40,
  max: 130,
  ticks: [40, 60, 80, 100, 120],
  title: 'LAUT',
  unit: 'Dezibel',
  colors: [COLORS.loud, COLORS.gold, COLORS.hot],
  format: (value) => String(Math.round(value)),
}
export const FREQUENCY_SCALE: GaugeScale = {
  min: 100,
  max: 3000,
  logarithmic: true,
  ticks: [100, 200, 500, 1000, 2000, 3000],
  tickFormat: (tick) => (tick < 1000 ? String(tick) : `${tick / 1000}k`),
  title: 'HOCH',
  unit: 'Hertz',
  colors: ['#ff4fb0', '#c86bff', '#ffd60a'],
  format: CATEGORIES.high.format,
}
