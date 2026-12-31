/** Height of the pictures in pixels at most: enough for a zoom to the face, and a dozen of them fit into the memory. */
const HEIGHT = 720

export interface Camera {
  stream: MediaStream
  /** The current picture; null while the camera has not delivered one yet. */
  snap(): HTMLCanvasElement | null
  close(): void
}

/** Opens the front camera. Throws when there is none or when it is not allowed. */
export async function openCamera(): Promise<Camera> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } } })
  const video = document.createElement('video')
  video.srcObject = stream
  video.muted = video.playsInline = true
  void video.play().catch((error) => console.error(error))
  return {
    stream,
    snap() {
      const { videoWidth: width, videoHeight: height } = video
      if (width === 0) return null
      const scale = Math.min(1, HEIGHT / height)
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) })
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
      return canvas
    },
    close() {
      video.srcObject = null
      for (const track of stream.getTracks()) track.stop()
    },
  }
}
