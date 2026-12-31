const RATE = 48000

export function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** Several people laughing: "ha-ha-ha" with voices of 250 to 600 Hz, each at its own speed, and breath noise. */
export function laughter(seconds: number, amplitude: number): Float32Array {
  const next = random(11)
  const people = Array.from({ length: 7 }, () => ({ hz: 250 + 350 * next(), rate: 4 + 2 * next(), offset: next(), phase: 0 }))
  return Float32Array.from({ length: seconds * RATE }, (_, i) => {
    let sum = 0
    for (const person of people) {
      const beat = ((i / RATE) * person.rate + person.offset) % 1
      const envelope = beat < 0.55 ? Math.sin((Math.PI * beat) / 0.55) : 0
      person.phase += (2 * Math.PI * person.hz * (1.1 - 0.25 * beat)) / RATE
      for (let k = 1; k <= 6; k++) sum += (envelope * Math.sin(k * person.phase)) / k
      sum += envelope * (next() - 0.5) * 1.5
    }
    return (sum * amplitude) / 5
  })
}
