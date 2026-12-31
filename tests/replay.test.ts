import { describe, expect, it } from 'vitest'
import { trackOf } from '../src/lib/analysis/replay'
import { ScreamSession } from '../src/lib/analysis/session'
import { DEFAULT_SETTINGS, type AnalysisSettings } from '../src/lib/analysis/settings'
import { synthScream } from '../src/lib/analysis/synth'

describe('replay', () => {
  it('shows running values although the recording was saved without a newer setting', () => {
    const session = new ScreamSession(48000, DEFAULT_SETTINGS, 75)
    session.push(synthScream({ sampleRate: 48000, durationS: 2, hz: 2000 }))
    const scream = session.result()
    // As saved for a while: the setting had another name.
    const { sustainDropDb, ...older } = scream.analysis
    const track = trackOf({ ...scream, analysis: { ...older, sustainRangeDb: sustainDropDb } as unknown as AnalysisSettings })
    expect(track.latest).toEqual(scream.metrics)
    expect(track.metrics[40]!.durationS).toBeCloseTo(41 * track.frameS)
  })
})
