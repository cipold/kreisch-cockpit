import { prepareCanvas } from '../ui/canvas'

/**
 * The canvas of a game in units that do not depend on the screen: the shorter side is always 900 units long, the longer side at least 900.
 * (0, 0) is at the top left.
 */
export interface Stage {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  /** The frame covers this much at the top and the bottom with the score and the voice; keep important things out of it. */
  top: number
  bottom: number
  /** Seconds since the game was opened, for animations that do not belong to the simulation. */
  timeS: number
  /** The user prefers less motion: no shaking, no flashing. */
  calm: boolean
}

export const SHORT_SIDE = 900

export function prepareStage(canvas: HTMLCanvasElement, timeS: number, insets: { top: number; bottom: number }): Stage {
  const { ctx, width, height } = prepareCanvas(canvas)
  const scale = Math.max(1, Math.min(width, height)) / SHORT_SIDE
  ctx.scale(scale, scale)
  return {
    ctx,
    width: width / scale,
    height: height / scale,
    top: insets.top / scale,
    bottom: insets.bottom / scale,
    timeS,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}
