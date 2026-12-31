import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import { findFace } from './face'
import { wholeSquare, zoomTo, type Square } from './zoom'

/** Side of the square GIF in pixels; enough for the result and small enough to keep hundreds of them. */
const SIZE = 240
const FRAME_MS = 600
const ZOOM_MS = 70
/** The end of the scream stays longer. */
const LAST_MS = 1300

export interface GifFrame extends Pick<ImageData, 'data' | 'width' | 'height'> {
  ms: number
}

/** The GIF of a scream: its pictures, and at the end a zoom to the face. Null without pictures. */
export async function createGif(pictures: HTMLCanvasElement[]): Promise<ArrayBuffer | null> {
  if (pictures.length === 0) return null
  const shots: { picture: HTMLCanvasElement; square: Square; ms: number }[] = pictures.map((picture) => ({
    picture,
    square: wholeSquare(picture.width, picture.height),
    ms: FRAME_MS,
  }))
  const found = await findFace(pictures)
  if (found) {
    const { picture, face } = found
    for (const square of zoomTo(face, picture.width, picture.height)) shots.push({ picture, square, ms: ZOOM_MS })
  }
  shots.at(-1)!.ms = LAST_MS

  const context = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })!
  return encodeGif(
    shots.map(({ picture, square: { x, y, side }, ms }) => () => {
      context.drawImage(picture, x, y, side, side, 0, 0, SIZE, SIZE)
      const { data, width, height } = context.getImageData(0, 0, SIZE, SIZE)
      return { data, width, height, ms }
    }),
  )
}

/** An endlessly repeated GIF. Pauses after every frame, so that the animation on the screen goes on. */
export async function encodeGif(frames: (() => GifFrame)[]): Promise<ArrayBuffer> {
  const gif = GIFEncoder()
  for (const frame of frames) {
    const { data, width, height, ms } = frame()
    const palette = quantize(data, 256)
    gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: ms })
    await new Promise((resolve) => setTimeout(resolve))
  }
  gif.finish()
  return gif.bytes().buffer
}

export const isGif = (file: ArrayBuffer) => String.fromCharCode(...new Uint8Array(file.slice(0, 4))) === 'GIF8'
