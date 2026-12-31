import type { SessionStatus } from '../analysis/session'

const INTERVAL_S = 2
const MOST = 12

/** Collects the pictures of one scream: at its start, every few seconds and at its end. */
export class Snapshots<Picture> {
  private pictures: Picture[] = []
  private intervalS = INTERVAL_S
  private nextS = 0

  constructor(private readonly snap: () => Picture | null) {}

  /** Call it regularly with the state of the session; `screamedS` is the length of the scream so far. */
  update(status: SessionStatus, screamedS: number): void {
    if (status === 'waiting') {
      // What began was not a scream after all.
      this.pictures = []
      this.intervalS = INTERVAL_S
      this.nextS = 0
    } else if (status === 'screaming' && screamedS >= this.nextS) {
      this.take()
      this.nextS += this.intervalS
      // A very long scream gets pictures in longer intervals instead of more and more of them.
      if (this.pictures.length < MOST) return
      this.pictures = this.pictures.filter((_, i) => i % 2 === 0)
      this.intervalS *= 2
      this.nextS = Math.ceil(screamedS / this.intervalS) * this.intervalS
    }
  }

  /** All pictures, with a last one of this moment. */
  finish(): Picture[] {
    this.take()
    return this.pictures
  }

  private take(): void {
    const picture = this.snap()
    if (picture !== null) this.pictures.push(picture)
  }
}
