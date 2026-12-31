import type { Frame } from '../analysis/analyzer'
import { COLORS, NUMBER_FONT, prepareCanvas, TEXT_FONT } from './canvas'
import { positionOf, type GaugeScale } from './gauge'
import { FREQUENCY_SCALE, LEVEL_SCALE } from './scales'

export interface TimelineData {
  frames: readonly Frame[]
  frameS: number
  durationS: number
  spanS: number
  recordS: number | null
  finished: boolean
}

/** Draws the scream over time: a bar for the duration, below it the level and the frequency on the same time axis. */
export function drawTimeline(canvas: HTMLCanvasElement, { frames, frameS, durationS, spanS, recordS, finished }: TimelineData): void {
  const { ctx, width, height } = prepareCanvas(canvas)
  const unit = height / 100
  // On a phone the timeline is so low that its texts need a larger share of it.
  const low = height < 110
  const textUnit = low ? unit * 1.5 : unit
  const left = Math.max(70, unit * 32)
  const right = width - unit * (low ? 12 : 6)
  const x = (t: number) => left + ((right - left) * t) / spanS
  const bar = { top: unit * 9, height: unit * 13 }
  const lanes = { level: { top: unit * 27, height: unit * 28 }, pitch: { top: unit * 60, height: unit * 28 } }

  ctx.textBaseline = 'middle'
  const label = (text: string, color: string, lane: { top: number; height: number }) => {
    ctx.font = `800 ${textUnit * 8}px ${TEXT_FONT}`
    ctx.textAlign = 'right'
    ctx.fillStyle = color
    ctx.fillText(text, left - unit * 3, lane.top + lane.height / 2)
    ctx.fillStyle = COLORS.track
    ctx.beginPath()
    ctx.roundRect(left, lane.top, right - left, lane.height, unit * 2)
    ctx.fill()
  }
  label('Dauer', COLORS.long, bar)
  label('Laut', COLORS.loud, lanes.level)
  label('Hoch', COLORS.high, lanes.pitch)

  ctx.font = `700 ${textUnit * 5.5}px ${NUMBER_FONT}`
  ctx.textAlign = 'center'
  // On a phone the labels need more room than one second has.
  const labelWidth = width < 600 ? ctx.measureText('00 s').width * 1.3 : 0
  const step = [1, 2, 5, 10].find((s) => spanS / s <= 13 && ((right - left) * s) / spanS >= labelWidth) ?? 15
  for (let t = 0; t <= spanS; t += step) {
    ctx.fillStyle = COLORS.track
    ctx.fillRect(x(t) - 1, lanes.level.top, 2, lanes.pitch.top + lanes.pitch.height - lanes.level.top)
    ctx.fillStyle = COLORS.muted
    ctx.fillText(`${t} s`, x(t), unit * 95)
  }

  const share = (value: number, scale: GaugeScale) => Math.max(0.02, positionOf(value, scale))
  frames.forEach((frame, i) => {
    const levelHeight = share(frame.db, LEVEL_SCALE) * lanes.level.height
    ctx.fillStyle = frame.clipped ? COLORS.hot : COLORS.loud
    // Whole pixels, so no seams show between the bars.
    const from = Math.floor(x(i * frameS))
    ctx.fillRect(from, lanes.level.top + lanes.level.height - levelHeight, Math.floor(x((i + 1) * frameS)) - from + 1, levelHeight)
  })

  ctx.strokeStyle = COLORS.high
  ctx.lineWidth = unit * 2.4
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  let previous: number | null = null
  frames.forEach(({ hz }, i) => {
    if (hz !== null) {
      const y = lanes.pitch.top + lanes.pitch.height * (1 - share(hz, FREQUENCY_SCALE) * 0.94)
      // A jump, e.g. to an overtone, is a gap and not a vertical line.
      const connected = previous !== null && Math.abs(hz - previous) < previous * 0.25
      if (connected) ctx.lineTo(x((i + 0.5) * frameS), y)
      else {
        ctx.moveTo(x((i + 0.5) * frameS), y)
        ctx.lineTo(x((i + 0.5) * frameS) + 0.1, y)
      }
    }
    previous = hz
  })
  ctx.stroke()

  if (frames.length > 0) {
    ctx.fillStyle = COLORS.long
    ctx.beginPath()
    ctx.roundRect(x(0), bar.top, Math.max(unit * 4, x(durationS) - x(0)), bar.height, unit * 2)
    ctx.fill()
    const flag = (t: number, text: string, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(x(t) - unit * 0.6, unit * 5, unit * 1.2, lanes.pitch.top + lanes.pitch.height - unit * 5)
      ctx.font = `800 ${unit * 7}px ${TEXT_FONT}`
      ctx.textAlign = x(t) > right - unit * 20 ? 'right' : 'left'
      ctx.fillText(text, x(t) + (ctx.textAlign === 'right' ? -1 : 1) * unit * 2, unit * 4)
    }
    if (durationS > spanS * 0.12 || !finished) flag(0, 'START', COLORS.ink)
    if (finished) flag(durationS, 'STOPP', COLORS.hot)
  }
  if (recordS !== null && recordS <= spanS) {
    ctx.fillStyle = COLORS.gold
    for (let y = bar.top - unit * 2; y < bar.top + bar.height + unit * 2; y += unit * 3) ctx.fillRect(x(recordS) - unit * 0.6, y, unit * 1.2, unit * 1.8)
    ctx.font = `800 ${textUnit * 7}px ${TEXT_FONT}`
    ctx.textAlign = 'left'
    // On a phone there is often no room beside the line.
    const fits = x(recordS) + unit * 2 + ctx.measureText('Rekord').width <= width
    if (fits && Math.abs(recordS - durationS) > spanS * 0.12) ctx.fillText('Rekord', x(recordS) + unit * 2, bar.top + bar.height / 2)
  }
}
