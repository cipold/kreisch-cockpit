import { audioContext } from './context'
import workletUrl from './capture.worklet.js?url&no-inline'

export interface Microphone {
  sampleRate: number
  close(): void
}

let workletLoaded: Promise<void> | undefined

/** Opens the microphone without the automatic volume control and noise filters that would falsify the measurement. */
export async function openMicrophone(onSamples: (samples: Float32Array) => void, onLost: () => void): Promise<Microphone> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No secure context', 'SecurityError')
  const context = await audioContext()
  workletLoaded ??= context.audioWorklet.addModule(workletUrl)
  await workletLoaded.catch((error) => {
    workletLoaded = undefined
    throw error
  })
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  })
  const source = context.createMediaStreamSource(stream)
  const capture = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
  capture.port.onmessage = (event: MessageEvent<Float32Array>) => onSamples(event.data)
  stream.getAudioTracks()[0]!.onended = onLost
  source.connect(capture)
  return {
    sampleRate: context.sampleRate,
    close() {
      capture.port.onmessage = null
      source.disconnect()
      for (const track of stream.getTracks()) track.stop()
    },
  }
}

export function microphoneError(error: unknown): string {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
      return 'Das Mikrofon ist nicht erlaubt. Bitte in der Adressleiste des Browsers das Mikrofon freigeben und noch einmal starten.'
    case 'NotFoundError':
      return 'Es wurde kein Mikrofon gefunden. Bitte ein Mikrofon anschließen und noch einmal starten.'
    case 'NotReadableError':
      return 'Das Mikrofon wird gerade von einem anderen Programm benutzt. Bitte das andere Programm schließen und noch einmal starten.'
    case 'SecurityError':
      return 'Das Mikrofon funktioniert nur, wenn die Seite über eine sichere Adresse (https://) geöffnet wird.'
    default:
      return 'Das Mikrofon konnte nicht gestartet werden. Bitte die Seite neu laden und noch einmal starten.'
  }
}
