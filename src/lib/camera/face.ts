import type { FaceDetection } from '@mediapipe/face_detection'
import script from '@mediapipe/face_detection/face_detection.js?url&no-inline'
import graph from '@mediapipe/face_detection/face_detection_short.binarypb?url&no-inline'
import model from '@mediapipe/face_detection/face_detection_short_range.tflite?url&no-inline'
import loader from '@mediapipe/face_detection/face_detection_solution_simd_wasm_bin.js?url&no-inline'
import program from '@mediapipe/face_detection/face_detection_solution_simd_wasm_bin.wasm?url&no-inline'
import type { Box } from './zoom'

/*
 * Everything runs on the device and comes from our own site. The newer package of the same project
 * (@mediapipe/tasks-vision) is not used because it reports its usage to a server.
 */
const FILES: Record<string, string> = {
  'face_detection_short.binarypb': graph,
  'face_detection_short_range.tflite': model,
  'face_detection_solution_simd_wasm_bin.js': loader,
  'face_detection_solution_simd_wasm_bin.wasm': program,
}
/** A picture without a zoom is better than a child waiting for its result. */
const PATIENCE_MS = 4000

type Find = (picture: HTMLCanvasElement) => Promise<Box | null>

async function load(): Promise<Find> {
  // The package only works as a classic script.
  await new Promise((resolve, reject) => {
    const element = Object.assign(document.createElement('script'), { src: script, onload: resolve, onerror: () => reject(new Error('No face detection')) })
    document.head.append(element)
  })
  const { FaceDetection: Detection } = window as unknown as { FaceDetection: typeof FaceDetection }
  const detection = new Detection({ locateFile: (name) => FILES[name] ?? name })
  detection.setOptions({ model: 'short', minDetectionConfidence: 0.5 })
  let face: Box | null = null
  detection.onResults(({ detections }) => {
    // Somebody may stand behind the child: the largest face is the closest one.
    const [closest] = detections.map(({ boundingBox }) => boundingBox).toSorted((a, b) => b.height - a.height)
    face = closest ? { x: closest.xCenter, y: closest.yCenter, height: closest.height } : null
  })
  const find: Find = async (picture) => {
    face = null
    await detection.send({ image: picture })
    return face
  }
  // The first search takes much longer than all others.
  await find(Object.assign(document.createElement('canvas'), { width: 64, height: 64 }))
  return find
}

let finder: Promise<Find | null> | undefined

/** Loads the face detection in the background; without it the GIFs just have no zoom. */
export function prepareFaces(): Promise<Find | null> {
  return (finder ??= load().catch((error) => {
    console.warn(error)
    finder = undefined
    return null
  }))
}

/** The latest picture with a face, and where the face is. */
export async function findFace(pictures: HTMLCanvasElement[]): Promise<{ picture: HTMLCanvasElement; face: Box } | null> {
  const search = async () => {
    const find = await prepareFaces()
    for (const picture of find ? pictures.toReversed() : []) {
      const face = await find!(picture)
      if (face) return { picture, face }
    }
    return null
  }
  const patience = new Promise<null>((resolve) => setTimeout(resolve, PATIENCE_MS, null))
  return Promise.race([search(), patience]).catch((error) => {
    console.warn(error)
    return null
  })
}
