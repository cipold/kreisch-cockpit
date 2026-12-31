/** A synthetic scream for tests and the debug view: harmonics, vibrato, a rising pitch and some noise. */
export function synthScream(options: { sampleRate: number; durationS: number; hz: number; amplitude?: number; leadS?: number; tailS?: number }): Float32Array {
  const { sampleRate, durationS, hz, amplitude = 0.5, leadS = 1, tailS = 1 } = options
  const samples = new Float32Array(Math.round((leadS + durationS + tailS) * sampleRate))
  let phase = 0
  let seed = 1
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 16807) % 2147483647
    const noise = (seed / 2147483647) * 2 - 1
    const t = i / sampleRate - leadS
    samples[i] = noise * 0.0005
    if (t < 0 || t >= durationS) continue
    const envelope = Math.min(1, t / 0.03, (durationS - t) / 0.03)
    phase += (2 * Math.PI * hz * (0.85 + 0.15 * (t / durationS)) * (1 + 0.01 * Math.sin(2 * Math.PI * 6 * t))) / sampleRate
    samples[i]! += amplitude * envelope * (0.8 * Math.sin(phase) + 0.15 * Math.sin(2 * phase) + 0.05 * noise)
  }
  return samples
}
