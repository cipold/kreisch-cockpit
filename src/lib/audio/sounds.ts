import { audioContext } from './context'

export function tone(context: AudioContext, hz: number, startS: number, durationS: number, volume: number, type: OscillatorType = 'triangle') {
  const start = context.currentTime + startS
  const oscillator = new OscillatorNode(context, { frequency: hz, type })
  const gain = new GainNode(context, { gain: 0 })
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationS)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + durationS)
}

export async function playTick(): Promise<void> {
  tone(await audioContext(), 440, 0, 0.18, 0.25, 'square')
}

export async function playStop(): Promise<void> {
  const context = await audioContext()
  tone(context, 330, 0, 0.18, 0.3, 'square')
  tone(context, 220, 0.18, 0.4, 0.3, 'square')
}

export async function playFanfare(): Promise<void> {
  const context = await audioContext()
  const melody: [hz: number, start: number, duration: number][] = [
    [523, 0, 0.18],
    [523, 0.15, 0.18],
    [523, 0.3, 0.18],
    [784, 0.45, 0.45],
    [659, 0.8, 0.25],
    [784, 1, 1],
  ]
  for (const [hz, start, duration] of melody) {
    tone(context, hz, start, duration, 0.25)
    tone(context, hz * 1.5, start, duration, 0.1, 'sawtooth')
  }
}

export async function playShatter(): Promise<void> {
  const context = await audioContext()
  const durationS = 1.2
  const buffer = context.createBuffer(1, context.sampleRate * durationS, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / data.length)
  const source = new AudioBufferSourceNode(context, { buffer })
  source
    .connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 3000 }))
    .connect(new GainNode(context, { gain: 0.5 }))
    .connect(context.destination)
  source.start()
  for (let i = 0; i < 14; i++) tone(context, 2500 + Math.random() * 4500, Math.random() * 0.8, 0.25, 0.06, 'sine')
}
