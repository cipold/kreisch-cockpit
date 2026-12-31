import { prepareCanvas } from './canvas'

const RAYS = 16
const RINGS = 8
const SHATTER_S = 2

interface Point {
  x: number
  y: number
}

/** A pane of glass over the screen. Cracks grow from one point; a broken pane falls down in shards. */
export class Glass {
  private points: Point[][] = []
  private size = ''
  private brokenS = 0

  draw(canvas: HTMLCanvasElement, damage: number, broken: boolean, elapsedS: number): void {
    const { ctx, width, height } = prepareCanvas(canvas)
    this.brokenS = broken ? this.brokenS + elapsedS : 0
    if (damage < 0.03 || this.brokenS > SHATTER_S) return
    if (this.size !== `${width}x${height}`) this.build(width, height)
    if (broken) this.drawShards(ctx, height)
    else this.drawCracks(ctx, damage, height)
  }

  private build(width: number, height: number): void {
    this.size = `${width}x${height}`
    const center = { x: width * 0.5, y: height * 0.42 }
    const reach = Math.hypot(width, height) * 0.62
    const jitter = (amount: number) => (Math.random() - 0.5) * amount
    this.points = Array.from({ length: RINGS + 1 }, (_, ring) =>
      Array.from({ length: RAYS }, (_, ray) => {
        const angle = ((ray + jitter(0.55)) / RAYS) * 2 * Math.PI
        const distance = reach * (ring / RINGS) ** 1.5 * (1 + jitter(0.3))
        return { x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance }
      }),
    )
  }

  private drawCracks(ctx: CanvasRenderingContext2D, damage: number, height: number): void {
    ctx.beginPath()
    for (let ray = 0; ray < RAYS; ray++) {
      // The rays do not grow at the same speed, so the pattern looks natural.
      const length = damage * RINGS * (0.65 + 0.35 * Math.abs(Math.sin(ray * 2.4)))
      for (let ring = 0; ring < length && ring < RINGS; ring++) {
        const [a, b] = [this.points[ring]![ray]!, this.points[ring + 1]![ray]!]
        const part = Math.min(1, length - ring)
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part)
        if (part === 1 && (ray + ring) % 3 !== 0) {
          const side = this.points[ring + 1]![(ray + 1) % RAYS]!
          ctx.moveTo(b.x, b.y)
          ctx.lineTo(side.x, side.y)
        }
      }
    }
    ctx.lineWidth = height * 0.006
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.35)'
    ctx.stroke()
    ctx.lineWidth = height * 0.002
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.stroke()
  }

  private drawShards(ctx: CanvasRenderingContext2D, height: number): void {
    const t = this.brokenS
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    for (let ring = 0; ring < RINGS; ring++) {
      for (let ray = 0; ray < RAYS; ray++) {
        const next = (ray + 1) % RAYS
        const shard = [this.points[ring]![ray]!, this.points[ring]![next]!, this.points[ring + 1]![next]!, this.points[ring + 1]![ray]!]
        const middle = { x: shard.reduce((sum, p) => sum + p.x, 0) / 4, y: shard.reduce((sum, p) => sum + p.y, 0) / 4 }
        const random = Math.abs(Math.sin(ring * 12.9 + ray * 78.2))
        const falling = Math.max(0, t - random * 0.35)
        ctx.save()
        ctx.translate(middle.x + (random - 0.5) * height * 0.5 * falling, middle.y + height * 1.1 * falling ** 2)
        ctx.rotate((random - 0.5) * 5 * falling)
        ctx.beginPath()
        for (const p of shard) ctx.lineTo(p.x - middle.x, p.y - middle.y)
        ctx.closePath()
        ctx.fillStyle = `rgba(190, 235, 255, ${0.12 + 0.25 * random})`
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
  }
}
