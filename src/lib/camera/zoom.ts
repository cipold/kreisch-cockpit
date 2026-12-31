/** Middle and height of a face, as shares of the width and the height of the picture. */
export interface Box {
  x: number
  y: number
  height: number
}

/** A square part of a picture in pixels. */
export interface Square {
  x: number
  y: number
  side: number
}

const STEPS = 7
/** The face with its hair and chin; the detected box ends at the forehead. */
const MARGIN = 1.9
/** Closer would only show blocks. */
const SMALLEST = 0.25

/** The largest square in the middle. */
export function wholeSquare(width: number, height: number): Square {
  const side = Math.min(width, height)
  return { x: (width - side) / 2, y: (height - side) / 2, side }
}

/** The parts of the picture that move from the whole picture to the face, without the whole picture itself. */
export function zoomTo(face: Box, width: number, height: number): Square[] {
  const from = wholeSquare(width, height)
  const side = Math.min(from.side, Math.max(from.side * SMALLEST, face.height * height * MARGIN))
  const inside = (middle: number, length: number) => Math.max(0, Math.min(length - side, middle - side / 2))
  // A little above the middle of the box, because of the forehead.
  const to = { x: inside(face.x * width, width), y: inside((face.y - face.height * 0.1) * height, height), side }
  return Array.from({ length: STEPS }, (_, i) => {
    const share = (i + 1) / STEPS
    const eased = share * share * (3 - 2 * share)
    const between = (a: number, b: number) => a + (b - a) * eased
    return { x: between(from.x, to.x), y: between(from.y, to.y), side: between(from.side, to.side) }
  })
}
