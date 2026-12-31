let context: AudioContext | undefined

/** The one audio context of the app. The first call must come from a tap, or the browser keeps it silent. */
export async function audioContext(): Promise<AudioContext> {
  context ??= new AudioContext()
  if (context.state !== 'running') await context.resume()
  return context
}
