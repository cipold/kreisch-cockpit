<script lang="ts">
  import { onDestroy } from 'svelte'
  import type uPlot from 'uplot'
  import ArrowLeft from '~icons/lucide/arrow-left'
  import Mic from '~icons/lucide/mic'
  import Pause from '~icons/lucide/pause'
  import PlayIcon from '~icons/lucide/play'
  import { History } from '../analysis/history'
  import { DEFAULT_SETTINGS, SETTING_RANGES, type Settings } from '../analysis/settings'
  import { synthScream } from '../analysis/synth'
  import { audioContext } from '../audio/context'
  import { microphoneError, openMicrophone, type Microphone } from '../audio/microphone'
  import { Player } from '../audio/player'
  import { game } from '../game/game.svelte'
  import { CATEGORY_LIST } from '../game/leaderboard'
  import type { Entry } from '../storage/entry'
  import Chart from '../ui/Chart.svelte'
  import { animate, COLORS } from '../ui/canvas'

  const VIEW_S = 10
  const KEYS = Object.keys(SETTING_RANGES) as (keyof Settings)[]

  let history = $state.raw(new History(48000, game.settings))
  let microphone: Microphone | null = null
  let player: Player | null = null
  let destroyed = false

  let mode = $state<'live' | 'paused' | 'playing'>('paused')
  let source = $state('')
  let cursor = $state(0)
  let length = $state(0)
  let frameS = $derived(history.frameS)
  let readout = $state({ db: 0, hz: null as number | null, peakHz: 0, peakDb: 0, medianDb: 0, clear: false, clipped: false, inScream: false })
  let spectrumChart: Chart
  let levelChart: Chart
  let pitchChart: Chart
  let timeRange: [number, number] = $state.raw([0, VIEW_S])

  const number = new Intl.NumberFormat('de-DE', { useGrouping: false, maximumFractionDigits: 1, minimumFractionDigits: 1 })

  const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })
  const recordings = $derived(game.entries.toSorted((a, b) => b.createdAt - a.createdAt))

  function describe({ name, metrics, createdAt }: Entry): string {
    const values = CATEGORY_LIST.map(({ value, format, unit }) => {
      const own = value(metrics)
      return own === null ? `– ${unit}` : `${format(own)} ${unit}`
    })
    return `${name}: ${values.join(', ')} (${dateFormat.format(createdAt)})`
  }

  function line(chart: uPlot, axis: 'x' | 'y', value: number, color: string, text = '', below = false) {
    const { ctx, bbox } = chart
    const at = chart.valToPos(value, axis, true)
    ctx.save()
    ctx.beginPath()
    ctx.rect(bbox.left, bbox.top, bbox.width, bbox.height)
    ctx.clip()
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineWidth = 2
    ctx.beginPath()
    if (axis === 'x') {
      ctx.moveTo(at, bbox.top)
      ctx.lineTo(at, bbox.top + bbox.height)
    } else {
      ctx.setLineDash([8, 6])
      ctx.moveTo(bbox.left, at)
      ctx.lineTo(bbox.left + bbox.width, at)
    }
    ctx.stroke()
    ctx.font = `${12 * devicePixelRatio}px sans-serif`
    ctx.textAlign = axis === 'x' ? 'left' : 'right'
    ctx.fillText(
      text,
      axis === 'x' ? at + 6 : bbox.left + bbox.width - 6,
      axis === 'x' ? bbox.top + (below ? 30 : 14) * devicePixelRatio : at + (below ? 14 * devicePixelRatio : -5),
    )
    ctx.restore()
  }

  function spectrumOverlay(chart: uPlot) {
    line(chart, 'y', readout.medianDb, COLORS.muted, 'Median')
    line(chart, 'y', readout.medianDb + game.settings.peakProminenceDb, COLORS.gold, 'Median + Abstand')
    line(chart, 'y', game.settings.minPeakDb, COLORS.hot, 'Mindestpegel', true)
    line(chart, 'x', readout.peakHz, COLORS.muted, `stärkster Peak${readout.clear ? '' : ' (nicht klar)'}`, true)
    if (readout.hz !== null) line(chart, 'x', readout.hz, COLORS.long, `Grundton ${Math.round(readout.hz)} Hz`)
  }

  function timeOverlay(chart: uPlot) {
    const { ctx, bbox } = chart
    ctx.save()
    ctx.fillStyle = 'rgba(180, 255, 61, 0.14)'
    for (const { startFrame, endFrame } of history.segments) {
      const from = Math.max(bbox.left, chart.valToPos(startFrame * frameS, 'x', true))
      const to = Math.min(bbox.left + bbox.width, chart.valToPos(endFrame * frameS, 'x', true))
      if (to > from) ctx.fillRect(from, bbox.top, to - from, bbox.height)
    }
    ctx.restore()
    line(chart, 'x', cursor * frameS, COLORS.ink)
  }

  function levelOverlay(chart: uPlot) {
    timeOverlay(chart)
    line(chart, 'y', history.startDb, COLORS.long, 'Start')
    line(chart, 'y', history.stopDb, COLORS.hot, 'Ende', true)
  }

  $effect(() =>
    animate(() => {
      length = history.frames.length
      if (mode === 'live') cursor = Math.max(0, length - 1)
      if (mode === 'live' && history.full) pause()
      if (mode === 'playing' && player) {
        cursor = Math.min(length - 1, Math.floor(player.positionS / frameS))
        if (!player.playing && player.positionS >= player.durationS) mode = 'paused'
      }

      // The view follows the cursor and keeps some context after it.
      const end = Math.max(VIEW_S, Math.min(length * frameS, cursor * frameS + VIEW_S / 3))
      timeRange = [end - VIEW_S, end]
      const first = Math.max(0, Math.floor(timeRange[0] / frameS))
      const visible = history.frames.slice(first, Math.ceil(end / frameS))
      const times = visible.map((_, i) => (first + i) * frameS)

      const spectrum = history.spectrum(cursor)
      if (spectrum) {
        const { db, peakHz, peakDb, medianDb, clipped, clear } = spectrum
        const hz = history.frames[cursor]?.hz ?? null
        const inScream = history.segments.some(({ startFrame, endFrame }) => cursor >= startFrame && cursor < endFrame)
        readout = { db, hz, peakHz, peakDb, medianDb, clipped, clear, inScream }
        const count = Math.ceil(game.settings.maxHz / spectrum.binHz)
        spectrumChart.setData(
          Array.from({ length: count }, (_, k) => k * spectrum.binHz),
          [...spectrum.bins.subarray(0, count)],
        )
      }
      levelChart.setData(
        times,
        visible.map(({ db }) => db),
      )
      pitchChart.setData(
        times,
        visible.map(({ hz }) => hz),
      )
    }),
  )

  function closeSource() {
    microphone?.close()
    microphone = null
    player?.pause()
    player = null
  }

  async function useMicrophone() {
    closeSource()
    try {
      const opened = await openMicrophone((samples) => mode === 'live' && history.push(samples), pause)
      if (destroyed) return opened.close()
      microphone = opened
      history = new History(opened.sampleRate, game.settings)
      source = 'Mikrofon'
      mode = 'live'
    } catch (error) {
      console.error(error)
      game.message = microphoneError(error)
    }
  }

  function useSamples(name: string, samples: Float32Array, sampleRate: number) {
    closeSource()
    history = new History(sampleRate, game.settings)
    history.push(samples)
    source = name
    cursor = 0
    mode = 'paused'
  }

  async function useEntry(select: HTMLSelectElement) {
    const entry = game.entries.find(({ id }) => id === select.value)
    select.value = ''
    const samples = entry && (await game.samplesOf(entry))
    if (samples && !destroyed) useSamples(describe(entry), samples, entry.sampleRate)
  }

  async function useFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const buffer = await (await audioContext()).decodeAudioData(await file.arrayBuffer())
      useSamples(file.name, buffer.getChannelData(0), buffer.sampleRate)
    } catch (error) {
      console.error(error)
      game.message = 'Diese Audiodatei kann nicht gelesen werden.'
    }
  }

  function pause() {
    player?.pause()
    mode = 'paused'
  }

  async function play() {
    if (length === 0) return
    player = new Player(history.samples(), history.sampleRate)
    player.seek(cursor >= length - 1 ? 0 : cursor * frameS)
    await player.play()
    mode = 'playing'
  }

  function seek(frame: number) {
    pause()
    cursor = Math.max(0, Math.min(length - 1, Math.round(frame)))
  }

  function change(key: keyof Settings, value: number) {
    game.saveSettings({ ...game.settings, [key]: value })
    history.apply(game.settings)
  }

  function reset() {
    // The calibration belongs to the microphone, not to the thresholds.
    game.saveSettings({ ...DEFAULT_SETTINGS, dbOffset: game.settings.dbOffset })
    history.apply(game.settings)
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement) return
    if (event.key === 'ArrowLeft') seek(cursor - 1)
    if (event.key === 'ArrowRight') seek(cursor + 1)
  }

  onDestroy(() => {
    destroyed = true
    closeSource()
  })
</script>

<svelte:window {onkeydown} />

<main>
  <header>
    <button class="button" onclick={() => (game.screen = { name: 'admin' })}><ArrowLeft /> Zurück</button>
    <button class="button" onclick={useMicrophone}><Mic /> Mikrofon</button>
    <button class="button" onclick={() => useSamples('Testton', synthScream({ sampleRate: 48000, durationS: 4, hz: 2600 }), 48000)}>Testton</button>
    <select class="button" aria-label="Gespeicherte Aufnahme" disabled={recordings.length === 0} onchange={(event) => useEntry(event.currentTarget)}>
      <option value="">Gespeicherte Aufnahme …</option>
      {#each recordings as entry (entry.id)}<option value={entry.id}>{describe(entry)}</option>{/each}
    </select>
    <label class="button">Audiodatei<input type="file" accept="audio/*" onchange={(event) => useFile(event.currentTarget)} /></label>
    <span class="source">{source || 'Bitte eine Quelle wählen'}</span>
  </header>

  <div class="body">
    <div class="charts">
      <Chart
        bind:this={spectrumChart}
        title="Frequenzspektrum"
        color={COLORS.ink}
        unit="dB"
        xRange={[0, game.settings.maxHz]}
        yRange={[0, 130]}
        overlay={spectrumOverlay}
      />
      <Chart
        bind:this={levelChart}
        title="Pegel (grün hinterlegt: erkanntes Kreischen)"
        color={COLORS.loud}
        unit="dB"
        xRange={timeRange}
        yRange={[20, 130]}
        overlay={levelOverlay}
        onpick={(t) => seek(t / frameS)}
      />
      <Chart
        bind:this={pitchChart}
        title="Grundton"
        color={COLORS.high}
        unit="Hz"
        xRange={timeRange}
        yRange={[0, 4000]}
        overlay={timeOverlay}
        onpick={(t) => seek(t / frameS)}
      />
    </div>

    <aside>
      <dl>
        <dt>Pegel</dt>
        <dd>{number.format(readout.db)} dB</dd>
        <dt>Grundton</dt>
        <dd class={{ yes: readout.hz !== null }}>{readout.hz === null ? '–' : `${number.format(readout.hz)} Hz`}</dd>
        <dt>Stärkster Peak</dt>
        <dd>{number.format(readout.peakHz)} Hz</dd>
        <dt>Peak-Pegel</dt>
        <dd>{number.format(readout.peakDb)} dB</dd>
        <dt>Über Median</dt>
        <dd>{number.format(readout.peakDb - readout.medianDb)} dB</dd>
        <dt>Klarer Peak</dt>
        <dd class={{ yes: readout.clear }}>{readout.clear ? 'ja' : 'nein'}</dd>
        <dt>Kreischen</dt>
        <dd class={{ yes: readout.inScream }}>{readout.inScream ? 'ja' : 'nein'}</dd>
        <dt>Übersteuert</dt>
        <dd class={{ bad: readout.clipped }}>{readout.clipped ? 'ja' : 'nein'}</dd>
      </dl>
      {#each KEYS as key (key)}
        {const { min, max, step, label, unit } = $derived(SETTING_RANGES[key])}
        <label class="setting">
          <span>{label}</span><output>{game.settings[key]} {unit}</output>
          <input type="range" {min} {max} {step} value={game.settings[key]} onchange={(event) => change(key, event.currentTarget.valueAsNumber)} />
        </label>
      {/each}
      <button class="button" onclick={reset}>Standardwerte</button>
    </aside>
  </div>

  <footer>
    {#if mode === 'paused'}
      <button class="button primary" disabled={length === 0} onclick={play}><PlayIcon /> Abspielen</button>
      {#if source === 'Mikrofon'}<button class="button" disabled={history.full} onclick={() => (mode = 'live')}><Mic /> Weiter</button>{/if}
    {:else}
      <button class="button primary" onclick={pause}><Pause /> Pause</button>
    {/if}
    <input type="range" aria-label="Zeit" min="0" max={Math.max(0, length - 1)} value={cursor} oninput={(event) => seek(event.currentTarget.valueAsNumber)} />
    <span class="time">{number.format(cursor * frameS)} / {number.format(length * frameS)} s</span>
  </footer>
</main>

<style>
  main {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    padding: 0.8rem 1.2rem;
    font-size: 1.2rem;
  }
  header,
  footer {
    display: flex;
    align-items: center;
    gap: 0.8rem;
  }
  .button {
    min-height: 2.9rem;
    font-size: 1.2rem;
  }
  select.button {
    width: 20rem;
    border: none;
  }
  .source {
    margin-left: auto;
    color: var(--muted);
  }
  .body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 20rem;
    gap: 0.8rem;
  }
  .charts {
    display: grid;
    grid-template-rows: 1.3fr 1fr 1fr;
    gap: 0.8rem;
    min-height: 0;
    min-width: 0;
  }
  aside {
    overflow-y: auto;
    padding: 0.8rem 1rem;
    border-radius: 1rem;
    background: var(--panel);
  }
  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 1rem;
    margin: 0 0 0.8rem;
  }
  dd {
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .yes {
    color: var(--long);
  }
  .bad {
    color: var(--hot);
  }
  .setting {
    display: grid;
    grid-template-columns: 1fr auto;
    margin-bottom: 0.4rem;
  }
  .setting input {
    grid-column: 1 / -1;
    width: 100%;
    accent-color: var(--long);
  }
  footer input {
    flex: 1;
    accent-color: var(--long);
  }
  .time {
    min-width: 9rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  header input {
    position: absolute;
    width: 1px;
    opacity: 0;
  }
</style>
