import { StreamAnalyzer } from '../analysis/analyzer'
import { MEASUREMENT_VERSION } from '../analysis/replay'
import { ScreamSession, startThreshold, type RecordedScream } from '../analysis/session'
import { DEFAULT_SETTINGS, sanitizeSettings, type Settings } from '../analysis/settings'
import { audioContext } from '../audio/context'
import { microphoneError, openMicrophone, type Microphone } from '../audio/microphone'
import { openCamera, type Camera } from '../camera/camera'
import { prepareFaces } from '../camera/face'
import { createGif } from '../camera/gif'
import { Snapshots } from '../camera/snapshots'
import { playShatter, playStop, playTick } from '../audio/sounds'
import { createBackup, readBackup } from '../storage/backup'
import { Database } from '../storage/database'
import type { Entry } from '../storage/entry'
import { isOutdated, remeasure } from '../storage/remeasure'
import { decodeWav, encodeWav } from '../storage/wav'
import { cleanName, playerKey, playersOf, recordsOf, type Player } from './leaderboard'

export type Screen =
  | { name: 'home'; highlight?: string }
  | { name: 'preparing' }
  | { name: 'countdown'; count: number }
  | { name: 'listening'; session: ScreamSession }
  | { name: 'stopped'; session: ScreamSession }
  | { name: 'result'; scream: RecordedScream; gif: ArrayBuffer | null }
  | { name: 'replay'; entry: Entry; scream: RecordedScream }
  | { name: 'arcade' }
  | { name: 'admin' }
  | { name: 'debug' }

const SETTINGS_KEY = 'kreisch-cockpit-settings'
const CAMERA_KEY = 'kreisch-cockpit-kamera'
const COUNTDOWN = 3
const STOPPED_MS = 2600

function loadSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'))
  } catch {
    return sanitizeSettings(null)
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The state of the whole app: which screen is shown, the saved screams and the settings. */
class Game {
  screen = $state.raw<Screen>({ name: 'home' })
  entries = $state.raw<Entry[]>([])
  settings = $state.raw<Settings>(loadSettings())
  /** The supervisor may switch the camera off. Without a camera the animals stay. */
  cameraWanted = $state(localStorage.getItem(CAMERA_KEY) !== 'aus')
  /** What the camera sees, so that everybody knows that it is on. */
  cameraView = $state.raw<MediaStream | null>(null)
  /** Addresses of the GIFs by the id of the entry. */
  private gifs = $state.raw<ReadonlyMap<string, string>>(new Map())
  /** A problem to show to the user, in plain words. */
  message = $state<string | null>(null)
  readonly records = $derived(recordsOf(this.entries))
  readonly players = $derived(playersOf(this.entries))

  private database: Database | null = null
  private microphone: Microphone | null = null
  private camera: Camera | null = null
  /** Nobody wants to be asked again before every scream. */
  private cameraFailed = false
  /** Changes with every round; an older round that is still waiting notices that it is over. */
  private round = 0

  async load(): Promise<void> {
    try {
      this.database = await Database.open()
      await this.remeasureOutdated(this.database)
      await this.refresh(this.database)
    } catch (error) {
      console.error(error)
      this.message = 'Die Bestenliste kann auf diesem Gerät nicht gespeichert werden. Vielleicht ist der Browser im privaten Modus.'
    }
  }

  private async refresh(database: Database): Promise<void> {
    const entries = await database.entries()
    const gifs: [id: string, url: string][] = []
    for (const { id } of entries) {
      const known = this.gifs.get(id)
      const gif = known ? undefined : await database.gif(id)
      const url = known ?? (gif && URL.createObjectURL(new Blob([gif], { type: 'image/gif' })))
      if (url) gifs.push([id, url])
    }
    const before = this.gifs
    this.gifs = new Map(gifs)
    for (const [id, url] of before) if (!this.gifs.has(id)) URL.revokeObjectURL(url)
    this.entries = entries
  }

  /** The GIF of this scream. */
  gifOf(entry: Entry): string | undefined {
    return this.gifs.get(entry.id)
  }

  /** The latest GIF of a child. */
  latestGifOf(name: string): string | undefined {
    const entries = this.entriesOf(playerKey(name)).toSorted((a, b) => b.createdAt - a.createdAt)
    return entries.map((entry) => this.gifOf(entry)).find((gif) => gif !== undefined)
  }

  setCameraWanted(wanted: boolean): void {
    this.cameraWanted = wanted
    this.cameraFailed = false
    if (wanted) localStorage.removeItem(CAMERA_KEY)
    else localStorage.setItem(CAMERA_KEY, 'aus')
  }

  saveSettings(settings: Settings): void {
    this.settings = sanitizeSettings(settings)
    // Only what differs from the defaults, so that better defaults of a new version take effect.
    const changed = Object.entries(this.settings).filter(([key, value]) => value !== DEFAULT_SETTINGS[key as keyof Settings])
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(Object.fromEntries(changed)))
  }

  async start(): Promise<void> {
    if (this.screen.name !== 'home') return
    const round = ++this.round
    this.screen = { name: 'preparing' }
    let onSamples: (samples: Float32Array) => void = () => {}
    let microphone: Microphone
    try {
      microphone = await openMicrophone(
        (samples) => onSamples(samples),
        () => this.abort('Das Mikrofon wurde getrennt. Bitte wieder anschließen und noch einmal starten.'),
      )
    } catch (error) {
      console.error(error)
      if (round === this.round) this.abort(microphoneError(error))
      return
    }
    if (round !== this.round) return microphone.close()
    this.microphone = microphone
    const camera = await this.tryCamera()
    if (round !== this.round) return camera?.close()
    this.camera = camera
    this.cameraView = camera?.stream ?? null

    const settings = this.settings
    const ambient: number[] = []
    const ambientAnalyzer = new StreamAnalyzer(microphone.sampleRate, settings)
    onSamples = (samples) => ambientAnalyzer.push(samples, (frame) => ambient.push(frame.db))
    for (let count = COUNTDOWN; count > 0; count--) {
      this.screen = { name: 'countdown', count }
      void playTick()
      await wait(1000)
      if (round !== this.round) return
    }

    // The start itself is silent: a sound from the speakers could trigger the measurement.
    const session = new ScreamSession(microphone.sampleRate, settings, startThreshold(ambient, settings))
    const snapshots = new Snapshots(() => camera?.snap() ?? null)
    onSamples = (samples) => {
      session.push(samples)
      snapshots.update(session.status, session.track.frames.length * session.track.frameS)
      if (session.status === 'timeout') this.abort('Nichts gehört! Geh näher ans Mikrofon und kreisch lauter.')
      if (session.status === 'finished' && this.screen.name === 'listening') void this.stop(session, snapshots, round)
    }
    this.screen = { name: 'listening', session }
  }

  /** Null without a camera or without the permission: the contest works without pictures. */
  private async tryCamera(): Promise<Camera | null> {
    if (!this.cameraWanted || this.cameraFailed) return null
    try {
      const camera = await openCamera()
      void prepareFaces()
      return camera
    } catch (error) {
      console.warn(error)
      this.cameraFailed = true
      return null
    }
  }

  private async stop(session: ScreamSession, snapshots: Snapshots<HTMLCanvasElement>, round: number): Promise<void> {
    const pictures = snapshots.finish()
    this.closeDevices()
    this.screen = { name: 'stopped', session }
    void ((session.track.glass.at(-1) ?? 0) >= 1 ? playShatter() : playStop())
    const [gif] = await Promise.all([createGif(pictures), wait(STOPPED_MS)])
    if (round === this.round) this.screen = { name: 'result', scream: session.result(), gif }
  }

  /** Ends the current round without a result. */
  abort(message: string | null = null): void {
    this.round++
    this.closeDevices()
    this.message = message
    this.screen = { name: 'home' }
  }

  private closeDevices(): void {
    this.microphone?.close()
    this.camera?.close()
    this.microphone = this.camera = this.cameraView = null
  }

  async saveScream(scream: RecordedScream, name: string, gif: ArrayBuffer | null): Promise<void> {
    const { samples, ...measured } = scream
    const entry: Entry = { ...measured, id: crypto.randomUUID(), name: cleanName(name), createdAt: Date.now(), measurementVersion: MEASUREMENT_VERSION }
    const saved = await this.change('Das Kreischen konnte nicht gespeichert werden. Vielleicht ist der Speicher des Geräts voll.', async (database) => {
      await database.save([{ entry, wav: encodeWav(samples, scream.sampleRate), gif: gif ?? undefined }])
      // Asks the browser not to clean up our data when space gets tight.
      void navigator.storage?.persist?.()
    })
    if (saved) this.screen = { name: 'home', highlight: entry.id }
  }

  async replay(entry: Entry): Promise<void> {
    void audioContext()
    const samples = await this.samplesOf(entry)
    if (samples) this.screen = { name: 'replay', entry, scream: { ...entry, samples } }
  }

  /** The recording of an entry; null (with a message to the user) when it cannot be read. */
  async samplesOf(entry: Entry): Promise<Float32Array | null> {
    try {
      const wav = await this.database?.recording(entry.id)
      if (!wav) throw new Error(`No recording for ${entry.id}`)
      return decodeWav(wav).samples
    } catch (error) {
      console.error(error)
      this.message = 'Diese Aufnahme kann nicht abgespielt werden.'
      return null
    }
  }

  playerOf(name: string): Player | undefined {
    return this.players.find(({ key }) => key === playerKey(name))
  }

  removeEntries(ids: string[]): Promise<boolean> {
    return this.change('Das Löschen hat nicht funktioniert.', (database) => database.remove(ids))
  }

  removePlayer(key: string): Promise<boolean> {
    return this.removeEntries(this.entriesOf(key).map(({ id }) => id))
  }

  renamePlayer(key: string, name: string): Promise<boolean> {
    const renamed = this.entriesOf(key).map((entry) => ({ ...entry, name: cleanName(name) }))
    return this.change('Das Umbenennen hat nicht funktioniert.', (database) => database.update(renamed))
  }

  entriesOf(key: string): Entry[] {
    return this.entries.filter((entry) => playerKey(entry.name) === key)
  }

  async backup(): Promise<Blob | null> {
    try {
      const items = []
      for (const entry of this.entries) {
        const wav = await this.database!.recording(entry.id)
        if (!wav) throw new Error(`No recording for ${entry.id}`)
        items.push({ entry, wav, gif: await this.database!.gif(entry.id) })
      }
      return new Blob([createBackup(items) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
    } catch (error) {
      console.error(error)
      this.message = 'Die Sicherung konnte nicht erstellt werden.'
      return null
    }
  }

  /** Adds the screams of a backup; a scream that is still here is replaced by its version in the backup. */
  restore(file: File): Promise<boolean> {
    return this.change('Diese Datei ist keine gültige Sicherung. Es wurde nichts geändert.', async (database) => {
      await database.save(readBackup(new Uint8Array(await file.arrayBuffer())))
      await this.remeasureOutdated(database)
    })
  }

  /** Brings results of an older version of the measurement up to date, so that all entries stay comparable. */
  private async remeasureOutdated(database: Database): Promise<void> {
    for (const entry of (await database.entries()).filter(isOutdated)) {
      const wav = await database.recording(entry.id)
      if (wav) await database.update([remeasure(entry, wav)])
    }
  }

  private async change(failure: string, action: (database: Database) => Promise<void>): Promise<boolean> {
    try {
      if (!this.database) throw new Error('No database')
      await action(this.database)
      await this.refresh(this.database)
      return true
    } catch (error) {
      console.error(error)
      this.message = failure
      return false
    }
  }
}

export const game = new Game()
