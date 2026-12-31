const HEADER_BYTES = 44

/** 16-bit mono WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(HEADER_BYTES + samples.length * 2)
  const view = new DataView(buffer)
  const text = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, buffer.byteLength - 8, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => view.setInt16(HEADER_BYTES + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true))
  return buffer
}

/** Reads only the format encodeWav writes. */
export function decodeWav(buffer: ArrayBuffer): { samples: Float32Array; sampleRate: number } {
  const view = new DataView(buffer)
  if (buffer.byteLength < HEADER_BYTES || view.getUint32(0) !== 0x52494646 || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16)
    throw new Error('Not a 16-bit mono WAV file')
  const length = Math.floor((buffer.byteLength - HEADER_BYTES) / 2)
  const samples = Float32Array.from({ length }, (_, i) => view.getInt16(HEADER_BYTES + i * 2, true) / 32767)
  return { samples, sampleRate: view.getUint32(24, true) }
}
