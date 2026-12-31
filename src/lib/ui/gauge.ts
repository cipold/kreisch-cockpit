import { COLORS, NUMBER_FONT, prepareCanvas, TEXT_FONT } from './canvas'

export interface GaugeScale {
  min: number
  max: number
  ticks: number[]
  /** Equal steps for equal ratios, the way we hear pitch: an octave has the same length everywhere. */
  logarithmic?: boolean
  tickFormat?: (tick: number) => string
  colors: [low: string, middle: string, high: string]
  unit: string
  title: string
  format: (value: number) => string
}

export interface GaugeValues {
  value: number | null
  max: number | null
  record: number | null
}

/** Place of a value on the scale, from 0 to 1. */
export function positionOf(value: number, { min, max, logarithmic }: GaugeScale): number {
  const share = logarithmic ? Math.log(Math.max(value, min) / min) / Math.log(max / min) : (value - min) / (max - min)
  return Math.max(0, Math.min(1, share))
}

const START = Math.PI * 0.75
const SWEEP = Math.PI * 1.5
const SEGMENTS = 54

function mix(from: string, to: string, share: number): string {
  const channel = (color: string, i: number) => parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16)
  return `rgb(${[0, 1, 2].map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * share)).join(' ')})`
}

/** A round instrument of a race car. It remembers the needle position to move smoothly. */
export class Gauge {
  private shown = 0
  private text = ''
  private textAge = Infinity

  constructor(private readonly scale: GaugeScale) {}

  private position(value: number): number {
    return positionOf(value, this.scale)
  }

  draw(canvas: HTMLCanvasElement, { value, max, record }: GaugeValues, elapsedS: number): void {
    const { ctx, width, height } = prepareCanvas(canvas)
    const { scale } = this
    const radius = Math.min(width * 0.46, height * 0.53)
    const cx = width / 2
    const cy = height * 0.55
    const target = value === null ? 0 : this.position(value)
    // Up quickly, down slowly, like the needle of a real instrument.
    this.shown += (target - this.shown) * Math.min(1, elapsedS * (target > this.shown ? 25 : 7))

    const angle = (share: number) => START + SWEEP * share
    const arc = (from: number, to: number, r: number, line: number, color: string) => {
      ctx.beginPath()
      ctx.arc(cx, cy, r, from, to)
      ctx.lineWidth = line
      ctx.strokeStyle = color
      ctx.stroke()
    }
    const segmentColor = (share: number) => {
      const [low, middle, high] = scale.colors
      return share < 0.6 ? mix(low, middle, share / 0.6) : mix(middle, high, (share - 0.6) / 0.4)
    }

    const ring = radius * 0.86
    const thickness = radius * 0.2
    if (this.shown > 0.01) {
      ctx.save()
      ctx.globalAlpha = 0.18
      arc(angle(0), angle(this.shown), ring, thickness * 1.7, segmentColor(this.shown))
      ctx.restore()
    }
    const step = 1 / SEGMENTS
    for (let i = 0; i < SEGMENTS; i++) {
      const lit = i * step < this.shown
      arc(angle(i * step), angle((i + 0.72) * step), ring, thickness, lit ? segmentColor((i + 0.5) * step) : COLORS.track)
    }

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = COLORS.muted
    ctx.font = `700 ${radius * 0.085}px ${NUMBER_FONT}`
    for (const tick of scale.ticks) {
      const a = angle(this.position(tick))
      ctx.fillText(scale.tickFormat?.(tick) ?? String(tick), cx + Math.cos(a) * radius * 0.655, cy + Math.sin(a) * radius * 0.655)
    }

    const marker = (at: number, color: string, outer: number) => {
      const a = angle(this.position(at))
      ctx.save()
      ctx.translate(cx + Math.cos(a) * radius * outer, cy + Math.sin(a) * radius * outer)
      ctx.rotate(a)
      ctx.beginPath()
      ctx.moveTo(-radius * 0.09, 0)
      ctx.lineTo(radius * 0.04, -radius * 0.065)
      ctx.lineTo(radius * 0.04, radius * 0.065)
      ctx.fillStyle = color
      ctx.fill()
      ctx.restore()
    }
    if (record !== null) marker(record, COLORS.gold, 0.99)
    if (max !== null) arc(angle(this.position(max)) - 0.014, angle(this.position(max)) + 0.014, ring, thickness * 1.35, COLORS.ink)

    // The digits change only a few times per second, otherwise nobody can read them.
    this.textAge += elapsedS
    const next = value === null ? '–' : scale.format(value)
    if (this.textAge > 0.09 && (next !== '–' || this.textAge > 0.4)) {
      this.text = next
      this.textAge = 0
    }
    ctx.fillStyle = COLORS.ink
    ctx.font = `900 ${radius * 0.33}px ${NUMBER_FONT}`
    ctx.fillText(this.text, cx, cy - radius * 0.06)
    ctx.fillStyle = scale.colors[0]
    ctx.font = `800 ${radius * 0.17}px ${TEXT_FONT}`
    ctx.fillText(scale.unit, cx, cy + radius * 0.22)
    ctx.font = `800 ${radius * 0.16}px ${TEXT_FONT}`
    ctx.fillText(scale.title, cx, cy - radius * 0.36)

    ctx.font = `900 ${radius * 0.13}px ${NUMBER_FONT}`
    ctx.fillStyle = COLORS.ink
    ctx.fillText(`MAX ${max === null ? '–' : scale.format(max)}`, cx, cy + radius * 0.56)
    if (record !== null) {
      ctx.font = `800 ${radius * 0.115}px ${TEXT_FONT}`
      ctx.fillStyle = COLORS.gold
      ctx.fillText(`Rekord ${scale.format(record)}`, cx, cy + radius * 0.75)
    }
  }
}
