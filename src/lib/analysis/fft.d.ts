declare module 'fft.js' {
  export default class FFT {
    constructor(size: number)
    createComplexArray(): number[]
    /** Fills only the first half of the spectrum: [re0, im0, re1, im1, ...]. */
    realTransform(out: number[], data: ArrayLike<number>): void
  }
}
