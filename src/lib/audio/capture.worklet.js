/* Runs on the audio thread: collects the samples and hands them over in larger chunks. */
const CHUNK = 1024

class Capture extends AudioWorkletProcessor {
  buffer = new Float32Array(CHUNK)
  filled = 0

  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples) return true
    // CHUNK is a multiple of the block size (128), so a block never spans two chunks.
    this.buffer.set(samples, this.filled)
    this.filled += samples.length
    if (this.filled >= CHUNK) {
      this.port.postMessage(this.buffer, [this.buffer.buffer])
      this.buffer = new Float32Array(CHUNK)
      this.filled = 0
    }
    return true
  }
}

registerProcessor('capture', Capture)
