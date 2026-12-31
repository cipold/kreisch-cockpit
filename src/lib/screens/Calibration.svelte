<script lang="ts">
  import { onDestroy } from 'svelte'
  import { StreamAnalyzer } from '../analysis/analyzer'
  import { SETTING_RANGES } from '../analysis/settings'
  import { microphoneError, openMicrophone, type Microphone } from '../audio/microphone'
  import { game } from '../game/game.svelte'

  /** Sound level meters average over about a second, so does this comparison. */
  const AVERAGE_FRAMES = 47

  let microphone: Microphone | null = null
  let destroyed = false
  let running = $state(false)
  let powers = $state.raw<number[]>([])
  let reference = $state<number>()

  /** Level without calibration. */
  const rawDb = $derived(powers.length ? 10 * Math.log10(powers.reduce((sum, p) => sum + p, 0) / powers.length) : null)
  const offset = $derived(rawDb === null || typeof reference !== 'number' ? null : Math.round(reference - rawDb))
  const { min, max } = SETTING_RANGES.dbOffset
  const possible = $derived(offset !== null && offset >= min && offset <= max)

  async function start() {
    try {
      let analyzer: StreamAnalyzer | undefined
      microphone = await openMicrophone((samples) => analyzer?.push(samples, ({ db }) => (powers = [...powers, 10 ** (db / 10)].slice(-AVERAGE_FRAMES))), stop)
      if (destroyed) return microphone.close()
      analyzer = new StreamAnalyzer(microphone.sampleRate, { ...game.settings, dbOffset: 0 })
      running = true
    } catch (error) {
      console.error(error)
      game.message = microphoneError(error)
    }
  }

  function stop() {
    microphone?.close()
    microphone = null
    running = false
    powers = []
    reference = undefined
  }

  onDestroy(() => {
    destroyed = true
    stop()
  })

  function apply() {
    game.saveSettings({ ...game.settings, dbOffset: offset! })
    stop()
  }
</script>

<section>
  <h2>Dezibel abgleichen</h2>
  <p class="muted">
    Ohne Abgleich sind die Dezibel geschätzt. Lege ein Handy mit Schallpegel-App neben das Mikrofon, mache ein gleichmäßiges lautes Geräusch und trage den Wert
    der App ein. Schon gespeicherte Ergebnisse ändern sich dadurch nicht.
  </p>
  {#if running}
    <p class="now">Hier: <strong>{rawDb === null ? '–' : Math.round(rawDb + game.settings.dbOffset)} dB</strong></p>
    <div class="row">
      <label>App zeigt <input type="number" inputmode="numeric" min="30" max="140" bind:value={reference} /> dB</label>
      <button class="button primary" disabled={!possible} onclick={apply}>Übernehmen</button>
      <button class="button" onclick={stop}>Abbrechen</button>
    </div>
    {#if offset !== null && !possible}<p>Dieser Wert passt nicht zum Mikrofon. Bitte noch einmal ablesen.</p>{/if}
  {:else}
    <div class="row"><button class="button" onclick={start}>Abgleich starten</button></div>
  {/if}
</section>

<style>
  .now {
    margin-top: 0.8rem;
    font-size: 2rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.8rem;
    margin-top: 0.8rem;
  }
  input {
    width: 7rem;
    height: 3.6rem;
    padding: 0 0.8rem;
    border: none;
    border-radius: 1rem;
    background: #fff;
    color: #0b1233;
    font-size: 1.7rem;
  }
</style>
