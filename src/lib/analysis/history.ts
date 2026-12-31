import { analyzeWindow, HOP_SIZE, StreamAnalyzer, WINDOW_SIZE, type Frame, type Spectrum } from './analyzer'
import { ScreamSession } from './session'
import type { Settings } from './settings'

export interface Segment {
  startFrame: number
  /** Exclusive. */
  endFrame: number
}

const MAX_SECONDS = 60

/** Audio with its analysis for the debug view. Changed settings can be applied to what was already recorded. */
export class History {
  frames: Frame[] = []
  private finished: Segment[] = []
  private hops: Float32Array[] = []
  private analyzer!: StreamAnalyzer
  private session!: ScreamSession
  private sessionStart = 0

  constructor(
    readonly sampleRate: number,
    private settings: Settings,
  ) {
    this.restart()
  }

  get frameS(): number {
    return HOP_SIZE / this.sampleRate
  }

  get full(): boolean {
    return this.frames.length * this.frameS >= MAX_SECONDS
  }

  /** The screams found, including one that has not ended yet; a saved recording stops before the silence that ends it. */
  get segments(): Segment[] {
    return this.session.status === 'screaming' ? [...this.finished, this.currentSegment()] : this.finished
  }

  get startDb(): number {
    return this.settings.minStartDb
  }

  get stopDb(): number {
    return this.session.stopDb
  }

  push(samples: Float32Array): void {
    this.analyzer.push(samples, (frame, hop) => {
      if (this.full) return
      this.hops.push(hop)
      this.frames.push(frame)
      this.session.push(hop)
      if (this.session.status === 'finished') this.finished.push(this.currentSegment())
      if (this.session.status === 'finished' || this.session.status === 'timeout') this.newSession()
    })
  }

  apply(settings: Settings): void {
    const samples = this.samples()
    this.settings = settings
    this.restart()
    this.push(samples)
  }

  samples(): Float32Array<ArrayBuffer> {
    const samples = new Float32Array(this.hops.length * HOP_SIZE)
    this.hops.forEach((hop, i) => samples.set(hop, i * HOP_SIZE))
    return samples
  }

  spectrum(frame: number): Spectrum | null {
    const hop = this.hops[frame]
    if (!hop) return null
    const window = new Float32Array(WINDOW_SIZE)
    const previous = this.hops[frame - 1]
    if (previous) window.set(previous)
    window.set(hop, WINDOW_SIZE - HOP_SIZE)
    return analyzeWindow(window, this.sampleRate, this.settings)
  }

  private currentSegment(): Segment {
    const startFrame = this.sessionStart + this.session.startFrame
    return { startFrame, endFrame: startFrame + this.session.track.soundLength }
  }

  private restart(): void {
    this.hops = []
    this.frames = []
    this.finished = []
    this.analyzer = new StreamAnalyzer(this.sampleRate, this.settings)
    this.newSession()
  }

  private newSession(): void {
    this.sessionStart = this.frames.length
    this.session = new ScreamSession(this.sampleRate, this.settings, this.settings.minStartDb)
  }
}
