/** Fits the canvas to its CSS size and the pixel density, clears it and returns its context in CSS pixels. */
export function prepareCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; width: number; height: number } {
  const ratio = Math.min(2, window.devicePixelRatio)
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  return { ctx, width, height }
}

/** Calls draw once per screen refresh until the returned function is called. Use it in $effect. */
export function animate(draw: (elapsedS: number) => void): () => void {
  let last = performance.now()
  let id = requestAnimationFrame(function next(now) {
    draw(Math.min(0.1, (now - last) / 1000))
    last = now
    id = requestAnimationFrame(next)
  })
  return () => cancelAnimationFrame(id)
}

export const COLORS = {
  loud: '#19e3ff',
  high: '#ff4fb0',
  long: '#b4ff3d',
  gold: '#ffd60a',
  hot: '#ff4a2e',
  ink: '#ffffff',
  muted: '#a9b4e0',
  track: 'rgba(150, 170, 255, 0.13)',
}
export const NUMBER_FONT = 'Orbitron, sans-serif'
export const TEXT_FONT = '"Baloo 2", sans-serif'
