import childIcon from '~icons/fluent-emoji/child?raw'
import parrotIcon from '~icons/fluent-emoji/parrot?raw'
import { COLORS } from '../../../ui/canvas'
import { drawSky, drawSprite, glow, mix, sprite, type Sprite } from '../../art'
import type { Stage } from '../../stage'
import { LONG_S, SHORT_S, type Echo } from './game'
import type { Note } from './pattern'

const parrot = sprite(parrotIcon)
const child = sprite(childIcon)

const MARGIN = 30
/** Room for the call between the parrot and the child. */
const ROW_GAP = 60
/** For signs on bright notes. */
const DARK = '#070b1f'
const FILL_ALPHA = 0.8
/** Sizes of a row of notes, in thicknesses. */
const LONG_WIDTH = 2.6
const GAP = 0.6

interface Box {
  x: number
  y: number
  width: number
  height: number
}
interface Slot {
  x: number
  width: number
}
interface Layout {
  /** Thickness of a note; a short one is a circle. */
  thickness: number
  slots: Slot[]
}

/** The parrot with its pattern, below it the child with its own screams, note under note. */
export function drawEcho(stage: Stage, game: Echo): void {
  drawSky(stage, 0, 0, ['#070b1f', '#1d4a6b'])
  const top = stage.top + 12
  const rowHeight = (stage.height - stage.bottom - 12 - top - ROW_GAP) / 2
  const row = (index: number): Box => ({ x: MARGIN, y: top + index * (rowHeight + ROW_GAP), width: stage.width - 2 * MARGIN, height: rowHeight })
  // On tall screens the figures stand above their notes, otherwise beside them.
  const tall = rowHeight > 440
  const singing = game.phase === 'demo' && game.demo !== null
  const screaming = game.phase === 'turn' && game.current !== null

  const upper = drawRow(stage, row(0), tall, parrot, game.parrotLight, singing, COLORS.gold)
  const lower = drawRow(stage, row(1), tall, child, game.childLight, screaming, COLORS.long)
  if (game.phase !== 'next') {
    drawTemplate(stage, game, upper.notes)
    drawOwn(stage, game, lower.notes)
  }
  game.sparks.draw(stage, -lower.x, -lower.y)
}

function drawRow(stage: Stage, box: Box, tall: boolean, figure: Sprite, light: number, loud: boolean, color: string): { x: number; y: number; notes: Box } {
  const { ctx, timeS, calm } = stage
  const radius = 50
  ctx.save()
  ctx.globalAlpha = mix(0.35, 1, light)
  glow(stage, light > 0.5 ? color : COLORS.muted, (path) => path.roundRect(box.x, box.y, box.width, box.height, radius), {
    fill: `rgba(17, 26, 66, ${mix(0.35, 0.85, light)})`,
    line: mix(2, 7, light),
  })
  ctx.restore()
  const space = tall ? box.height * 0.52 : Math.min(box.height, box.width * 0.24)
  const x = tall ? box.x + box.width / 2 : box.x + space / 2 + 10
  const y = tall ? box.y + space / 2 + 10 : box.y + box.height / 2
  const size = space * mix(0.62, 0.86, light)
  if (loud) drawWaves(stage, x, y, size, color)
  const squash = loud && !calm ? 1 + 0.07 * Math.sin(timeS * 26) : 1
  drawSprite(stage, figure, x, y, size, { alpha: mix(0.55, 1, light), squash })
  const notes = tall
    ? { x: box.x + 30, y: box.y + space + 10, width: box.width - 60, height: box.height - space - 35 }
    : { x: box.x + space + 30, y: box.y + 20, width: box.width - space - 60, height: box.height - 40 }
  return { x, y, notes }
}

function drawWaves(stage: Stage, x: number, y: number, size: number, color: string): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const share = stage.calm ? i / 3 : (stage.timeS * 1.6 + i / 3) % 1
      const middle = side > 0 ? 0 : Math.PI
      stage.ctx.save()
      stage.ctx.globalAlpha = 1 - share
      glow(stage, color, (path) => path.arc(x, y, size * (0.48 + 0.24 * share), middle - 0.4, middle + 0.4), { line: 6 })
      stage.ctx.restore()
    }
  }
}

/** The same for both rows, so that every scream is right below its note. */
function layoutNotes(pattern: readonly Note[], area: Box): Layout {
  const widths = pattern.map(({ long }) => (long ? LONG_WIDTH : 1))
  const total = widths.reduce((sum, width) => sum + width, 0) + GAP * (pattern.length - 1)
  const thickness = Math.min(120, area.width / total, area.height * 0.38)
  let x = area.x + (area.width - total * thickness) / 2
  const slots = widths.map((width) => {
    const slot = { x, width: width * thickness }
    x += (width + GAP) * thickness
    return slot
  })
  return { thickness, slots }
}

const colorOf = ({ high }: Note) => (high === null ? COLORS.gold : high ? COLORS.high : COLORS.loud)
/** Middle of a note; height 0 is low, 1 is high. */
const noteY = (area: Box, thickness: number, height: number) => mix(area.y + area.height - thickness * 0.62, area.y + thickness * 0.62, height)
const heightOfNote = ({ high }: Note) => (high === null ? 0.5 : high ? 1 : 0)

type Look = 'faint' | 'outline' | 'filled'

function capsule(stage: Stage, x: number, y: number, width: number, thickness: number, color: string, look: Look): void {
  const { ctx } = stage
  const shape = (path: CanvasRenderingContext2D) => path.roundRect(x, y - thickness / 2, Math.max(width, thickness), thickness, thickness / 2)
  ctx.save()
  ctx.beginPath()
  shape(ctx)
  if (look === 'faint') {
    ctx.globalAlpha = 0.4
    ctx.lineWidth = 4
    ctx.strokeStyle = color
    ctx.stroke()
  } else if (look === 'filled') {
    ctx.globalAlpha = FILL_ALPHA
    ctx.fillStyle = color
    ctx.fill()
  }
  ctx.restore()
  if (look !== 'faint') glow(stage, color, shape)
}

/** Tells high and low apart without colors. */
function drawArrow({ ctx }: Stage, x: number, y: number, size: number, up: boolean, color: string): void {
  const s = (up ? -1 : 1) * size
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y + s * 0.5)
  ctx.lineTo(x - size * 0.5, y - s * 0.35)
  ctx.lineTo(x + size * 0.5, y - s * 0.35)
  ctx.fill()
  ctx.restore()
}

function drawTemplate(stage: Stage, game: Echo, area: Box): void {
  const { thickness, slots } = layoutNotes(game.pattern, area)
  // What the child has done steps back, so that the rest stands out.
  const done = game.phase === 'turn' ? game.own.length : 0
  for (const [i, note] of game.pattern.entries()) {
    const { x, width } = slots[i]!
    const y = noteY(area, thickness, heightOfNote(note))
    const playing = game.demo?.index === i ? game.demo.lengthS : null
    const known = (game.phase !== 'demo' || i < game.demoStarted) && i >= done
    capsule(stage, x, y, width, thickness, colorOf(note), playing === null && known ? 'filled' : playing === null ? 'faint' : 'outline')
    if (playing !== null) capsule(stage, x, y, (width * playing) / (note.long ? LONG_S : SHORT_S), thickness, COLORS.ink, 'filled')
    if (note.high !== null) drawArrow(stage, x + width / 2, y, thickness * 0.55, note.high, known && playing === null ? DARK : colorOf(note))
  }
}

function drawOwn(stage: Stage, game: Echo, area: Box): void {
  const { timeS, calm } = stage
  const { thickness, slots } = layoutNotes(game.pattern, area)
  const own = game.current ? [...game.own, game.current] : game.own
  for (const [i, note] of game.pattern.entries()) {
    const { x, width } = slots[i]!
    const y = noteY(area, thickness, heightOfNote(note))
    const scream = own[i]
    const isNext = game.phase === 'turn' && !game.current && i === own.length
    const growing = game.current !== null && i === own.length - 1
    const wrong = scream !== undefined && !growing && scream.verdict !== 'ok'
    // The goal stays visible behind a scream that has not reached it.
    if (!scream || growing || wrong) {
      const color = isNext || scream ? COLORS.ink : COLORS.muted
      capsule(stage, x, y, width, thickness, color, isNext || scream ? 'outline' : 'faint')
      const ticked = growing && note.long && scream?.verdict === 'ok'
      if (note.high !== null && !ticked) drawArrow(stage, x + width / 2, y, thickness * 0.55, note.high, color)
      if (isNext) drawPointer(stage, x + width / 2, y - thickness / 2, calm ? 0 : 8 * Math.sin(timeS * 7))
    }
    if (!scream) continue
    const good = scream.verdict === 'ok'
    // The gap to the next note stays visible.
    const wide = Math.min((scream.lengthS / LONG_S) * LONG_WIDTH * thickness, width + thickness * 0.4)
    const shownY = noteY(area, thickness, good && !growing ? heightOfNote(note) : scream.height)
    const color = wrong ? COLORS.hot : growing && !(note.long && good) ? COLORS.gold : COLORS.long
    // A finished good scream takes the shape of its note; a wrong one shows what was different.
    const shownWidth = good && !growing ? width : wide
    capsule(stage, x, shownY, shownWidth, thickness, color, 'filled')
    if (wrong || !growing || (note.long && good)) drawMark(stage, x + Math.max(shownWidth, thickness) / 2, shownY, thickness * 0.5, !wrong)
  }
}

/** Points down at the note that comes next. */
function drawPointer(stage: Stage, x: number, y: number, bounce: number): void {
  const tip = y - 22 + bounce
  glow(
    stage,
    COLORS.long,
    (path) => {
      path.moveTo(x, tip)
      path.lineTo(x - 18, tip - 26)
      path.lineTo(x + 18, tip - 26)
      path.closePath()
    },
    { fill: COLORS.long, line: 3 },
  )
}

function drawMark({ ctx }: Stage, x: number, y: number, size: number, good: boolean): void {
  const s = size / 2
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.26
  ctx.strokeStyle = good ? DARK : COLORS.ink
  ctx.beginPath()
  if (good) {
    ctx.moveTo(x - s, y)
    ctx.lineTo(x - s * 0.25, y + s * 0.75)
    ctx.lineTo(x + s, y - s * 0.75)
  } else {
    ctx.moveTo(x - s * 0.8, y - s * 0.8)
    ctx.lineTo(x + s * 0.8, y + s * 0.8)
    ctx.moveTo(x + s * 0.8, y - s * 0.8)
    ctx.lineTo(x - s * 0.8, y + s * 0.8)
  }
  ctx.stroke()
  ctx.restore()
}
