import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { isGif } from '../camera/gif'
import type { Stored } from './database'
import { isEntry } from './entry'
import { decodeWav } from './wav'

const FORMAT = 'kreisch-cockpit-1'

/** A ZIP file with the list and one ordinary WAV file per scream, and its GIF if there is one. */
export function createBackup(items: Stored[]): Uint8Array {
  const files: Record<string, Uint8Array> = {
    'bestenliste.json': strToU8(JSON.stringify({ format: FORMAT, entries: items.map(({ entry }) => entry) }, null, 2)),
  }
  for (const { entry, wav, gif } of items) {
    files[`aufnahmen/${entry.id}.wav`] = new Uint8Array(wav)
    if (gif) files[`gifs/${entry.id}.gif`] = new Uint8Array(gif)
  }
  return zipSync(files, { level: 1 })
}

export function readBackup(data: Uint8Array): Stored[] {
  const files = unzipSync(data)
  const list = files['bestenliste.json']
  if (!list) throw new Error('bestenliste.json is missing')
  const content = JSON.parse(strFromU8(list)) as { format?: unknown; entries?: unknown }
  if (content.format !== FORMAT || !Array.isArray(content.entries) || !content.entries.every(isEntry)) throw new Error('Unknown backup format')
  return content.entries.map((entry) => {
    const file = files[`aufnahmen/${entry.id}.wav`]
    if (!file) throw new Error(`Recording ${entry.id} is missing`)
    const wav = file.slice().buffer
    decodeWav(wav)
    const gif = files[`gifs/${entry.id}.gif`]?.slice().buffer
    if (gif && !isGif(gif)) throw new Error(`Picture ${entry.id} is damaged`)
    return { entry, wav, gif }
  })
}
