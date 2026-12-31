import { audioContext } from './context'

/** Plays samples with pause and seek. The position follows the audio clock. */
export class Player {
  private source: AudioBufferSourceNode | null = null
  private context: AudioContext | null = null
  private startedAt = 0
  private offset = 0
  private request = 0

  constructor(
    private readonly samples: Float32Array,
    private readonly sampleRate: number,
    private readonly onEnd: () => void = () => {},
  ) {}

  get durationS(): number {
    return this.samples.length / this.sampleRate
  }

  get playing(): boolean {
    return this.source !== null
  }

  get positionS(): number {
    const elapsed = this.source && this.context ? Math.max(0, this.context.currentTime - this.startedAt) : 0
    return Math.min(this.durationS, this.offset + elapsed)
  }

  async play(): Promise<void> {
    const request = ++this.request
    const context = await audioContext()
    // A pause or another play may have come in while the context was starting.
    if (request !== this.request) return
    this.stopSource()
    if (this.offset >= this.durationS) this.offset = 0
    const buffer = context.createBuffer(1, this.samples.length, this.sampleRate)
    buffer.getChannelData(0).set(this.samples)
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.onended = () => {
      this.source = null
      this.offset = this.durationS
      this.onEnd()
    }
    source.start(0, this.offset)
    this.context = context
    this.startedAt = context.currentTime
    this.source = source
  }

  pause(): void {
    this.request++
    this.offset = this.positionS
    this.stopSource()
  }

  seek(positionS: number): void {
    const wasPlaying = this.playing
    this.pause()
    this.offset = Math.max(0, Math.min(this.durationS, positionS))
    if (wasPlaying) void this.play()
  }

  private stopSource(): void {
    if (!this.source) return
    this.source.onended = null
    this.source.stop()
    this.source = null
  }
}
