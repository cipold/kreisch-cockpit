import { COLORS, NUMBER_FONT, TEXT_FONT } from '../ui/canvas'
import type { Stage } from './stage'

/** The common look of the games: night sky, glowing lines in the colors of the app and Fluent Emoji as figures. */

const TAU = 2 * Math.PI
/** A number from 0 to 1 that is always the same for the same index; for things scattered in the background. */
export const scatter = (index: number, salt = 0) => {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
/** Moves a value towards a target, at the same speed for every step length; larger `speed` is faster. */
export const approach = (value: number, target: number, speed: number, dt: number) => target + (value - target) * Math.exp(-speed * dt)

export interface Sprite {
  image: HTMLCanvasElement | null
}

/** Sharp enough for the largest figures on a screen with twice the density. */
const SPRITE_SIZE = 768

/** Address of the picture of an icon, for <img> and canvas. */
export const iconUrl = (svg: string) =>
  // With a fixed size the browser draws the SVG sharply on large screens.
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    svg
      .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
      .replace(/ width="[^"]*"/, ' width="512"')
      .replace(/ height="[^"]*"/, ' height="512"'),
  )}`

/** A figure from the SVG of an icon (import x from '~icons/fluent-emoji/x?raw'). Create it once, outside of the game class. */
export function sprite(svg: string): Sprite {
  // Without a browser (tests) there is no picture.
  const result: Sprite = { image: null }
  if (typeof Image === 'undefined') return result
  const image = new Image()
  image.onload = () => {
    // Drawn once: the filters of the icons are much too slow to be computed in every frame.
    const canvas = Object.assign(document.createElement('canvas'), { width: SPRITE_SIZE, height: SPRITE_SIZE })
    canvas.getContext('2d')!.drawImage(image, 0, 0, SPRITE_SIZE, SPRITE_SIZE)
    result.image = canvas
  }
  image.src = iconUrl(svg)
  return result
}

export function drawSprite(
  { ctx }: Stage,
  { image }: Sprite,
  x: number,
  y: number,
  size: number,
  options: { angle?: number; alpha?: number; flip?: boolean; squash?: number } = {},
): void {
  if (!image) return
  const { angle = 0, alpha = 1, flip = false, squash = 1 } = options
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(flip ? -1 / squash : 1 / squash, squash)
  ctx.drawImage(image, -size / 2, -size / 2, size, size)
  ctx.restore()
}

/** Night sky with stars that pass by at three speeds. `x` and `y` are the position of the view. */
export function drawSky({ ctx, width, height, timeS }: Stage, x = 0, y = 0, colors: [top: string, bottom: string] = ['#070b1f', '#24308a']): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, colors[0])
  gradient.addColorStop(1, colors[1])
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#fff'
  const wrap = (value: number, size: number) => ((value % size) + size) % size
  for (let i = 0; i < 90; i++) {
    const depth = 1 + (i % 3)
    const size = 1.2 + depth * 0.9
    ctx.globalAlpha = 0.25 + 0.2 * depth * (0.6 + 0.4 * Math.sin(timeS * (1 + scatter(i, 3)) + i))
    ctx.beginPath()
    ctx.arc(wrap(scatter(i, 1) * width - x * depth * 0.08, width), wrap(scatter(i, 2) * height - y * depth * 0.08, height), size, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** Shape with the glow of the app. `path` only adds the path. */
export function glow({ ctx }: Stage, color: string, path: (ctx: CanvasRenderingContext2D) => void, options: { fill?: string; line?: number } = {}): void {
  const { fill, line = 5 } = options
  ctx.save()
  ctx.beginPath()
  path(ctx)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = color
  const around = ctx.globalAlpha
  // Two wide, faint lines instead of a shadow, which is slow on tablets.
  for (const [width, alpha] of [
    [line * 4, 0.12],
    [line * 2.2, 0.22],
    [line, 1],
  ] as const) {
    ctx.lineWidth = width
    ctx.globalAlpha = around * alpha
    ctx.stroke()
  }
  ctx.restore()
}

/** Text that stays readable on any background. */
export function drawText(
  { ctx }: Stage,
  text: string,
  x: number,
  y: number,
  options: { size?: number; color?: string; align?: CanvasTextAlign; numbers?: boolean; alpha?: number } = {},
): void {
  const { size = 44, color = COLORS.ink, align = 'center', numbers = false, alpha = 1 } = options
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = numbers ? `900 ${size}px ${NUMBER_FONT}` : `800 ${size}px ${TEXT_FONT}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.22
  ctx.strokeStyle = '#070b1f'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.restore()
}

/** The rocket of all space games, seen from the side; the nose points up at angle 0. `power` (0 to 1) is its flame. (x, y) is its middle. */
export function drawRocket(
  stage: Stage,
  x: number,
  y: number,
  size: number,
  options: { angle?: number; power?: number; color?: string; alpha?: number } = {},
): void {
  const { ctx, timeS } = stage
  const { angle = 0, power = 0, color = COLORS.hot, alpha = 1 } = options
  const s = size / 100
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(s, s)
  if (power > 0.02) {
    const length = 18 + 75 * power + 7 * Math.sin(timeS * 45) * power
    for (const [width, share, fill] of [
      [15, 1, '#ff4a2e'],
      [10, 0.7, '#ffd60a'],
      [5, 0.42, '#ffffff'],
    ] as const) {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(-width, 34)
      ctx.quadraticCurveTo(-width * 0.9, 34 + length * share * 0.6, 0, 34 + length * share)
      ctx.quadraticCurveTo(width * 0.9, 34 + length * share * 0.6, width, 34)
      ctx.fill()
    }
  }
  ctx.fillStyle = color
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(side * 16, 6)
    ctx.quadraticCurveTo(side * 38, 18, side * 34, 46)
    ctx.lineTo(side * 14, 32)
    ctx.fill()
  }
  const hull = ctx.createLinearGradient(-22, 0, 22, 0)
  hull.addColorStop(0, '#ffffff')
  hull.addColorStop(1, '#a9b4e0')
  ctx.fillStyle = hull
  ctx.beginPath()
  ctx.moveTo(0, -50)
  ctx.bezierCurveTo(26, -28, 26, 12, 15, 36)
  ctx.lineTo(-15, 36)
  ctx.bezierCurveTo(-26, 12, -26, -28, 0, -50)
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -50)
  ctx.bezierCurveTo(9, -42, 15, -34, 17, -24)
  ctx.lineTo(-17, -24)
  ctx.bezierCurveTo(-15, -34, -9, -42, 0, -50)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, -6, 9.5, 0, TAU)
  ctx.fillStyle = '#19e3ff'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#1c2860'
  ctx.stroke()
  ctx.restore()
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  ageS: number
  lifeS: number
  size: number
  color: string
  gravity: number
}

/** Sparks, smoke and confetti. Belongs to the simulation, so it takes its randomness from the game. */
export class Particles {
  private items: Particle[] = []

  constructor(
    private readonly random: () => number,
    private readonly limit = 220,
  ) {}

  burst(
    x: number,
    y: number,
    count: number,
    options: { colors?: readonly string[]; speed?: number; angle?: number; spread?: number; size?: number; lifeS?: number; gravity?: number } = {},
  ): void {
    const { colors = [COLORS.gold, COLORS.hot, COLORS.ink], speed = 320, angle = 0, spread = TAU, size = 9, lifeS = 0.8, gravity = 0 } = options
    for (let i = 0; i < count && this.items.length < this.limit; i++) {
      const direction = angle + (this.random() - 0.5) * spread
      const velocity = speed * (0.35 + 0.65 * this.random())
      this.items.push({
        x,
        y,
        vx: Math.sin(direction) * velocity,
        vy: -Math.cos(direction) * velocity,
        ageS: 0,
        lifeS: lifeS * (0.6 + 0.4 * this.random()),
        size: size * (0.5 + this.random()),
        color: colors[Math.floor(this.random() * colors.length)]!,
        gravity,
      })
    }
  }

  update(dt: number): void {
    for (const p of this.items) {
      p.ageS += dt
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    this.items = this.items.filter((p) => p.ageS < p.lifeS)
  }

  /** Positions are in the coordinates of the game; `x` and `y` are the position of the view. */
  draw({ ctx }: Stage, x = 0, y = 0): void {
    ctx.save()
    const around = ctx.globalAlpha
    for (const p of this.items) {
      const rest = 1 - p.ageS / p.lifeS
      ctx.globalAlpha = around * rest
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x - x, p.y - y, p.size * (0.4 + 0.6 * rest), 0, TAU)
      ctx.fill()
    }
    ctx.restore()
  }
}
