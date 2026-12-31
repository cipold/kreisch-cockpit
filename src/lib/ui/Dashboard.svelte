<script lang="ts" module>
  import type { Frame } from '../analysis/analyzer'
  import type { Metrics } from '../analysis/track'

  /** What the instruments show at one moment. */
  export interface DashboardState {
    live: Frame | null
    frames: readonly Frame[]
    frameS: number
    metrics: Metrics
    glass: number
    /** Fixed length of the time axis; without it the axis grows with the scream. */
    spanS?: number
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'
  import { CATEGORIES, type Records } from '../game/leaderboard'
  import { animate } from './canvas'
  import { Gauge } from './gauge'
  import { Glass } from './glass'
  import { FREQUENCY_SCALE, LEVEL_SCALE } from './scales'
  import { drawTimeline } from './timeline'

  interface Props {
    /** Called for every picture. */
    read: () => DashboardState
    records: Records
    finished: boolean
    broken: boolean
    header: Snippet
    footer?: Snippet
  }
  let { read, records, finished, broken, header, footer }: Props = $props()

  const SPANS = [10, 15, 20, 30, 45, 61]
  let levelCanvas: HTMLCanvasElement
  let pitchCanvas: HTMLCanvasElement
  let timelineCanvas: HTMLCanvasElement
  let glassCanvas: HTMLCanvasElement
  let seconds = $state('0,0')
  let clipped = $state(false)

  $effect(() => {
    const level = new Gauge(LEVEL_SCALE)
    const pitch = new Gauge(FREQUENCY_SCALE)
    const glass = new Glass()
    let spanS = SPANS[0]!
    let clippedS = 0
    return animate((elapsedS) => {
      const { live, frames, frameS, metrics, glass: damage, spanS: fixedSpanS } = read()
      const { durationS, maxDb, maxHz } = metrics
      const target = fixedSpanS ?? SPANS.find((span) => span >= durationS + 1) ?? SPANS.at(-1)!
      spanS = fixedSpanS ?? spanS + (target - spanS) * Math.min(1, elapsedS * 5)
      level.draw(levelCanvas, { value: live?.db ?? null, max: maxDb, record: records.loud }, elapsedS)
      pitch.draw(pitchCanvas, { value: live?.hz ?? null, max: maxHz, record: records.high }, elapsedS)
      drawTimeline(timelineCanvas, { frames, frameS, durationS, spanS, recordS: records.long, finished })
      glass.draw(glassCanvas, damage, broken, elapsedS)
      seconds = CATEGORIES.long.format(durationS)
      clippedS = live?.clipped ? 1 : clippedS - elapsedS
      clipped = clippedS > 0
    })
  })
</script>

<main class="dashboard">
  <header>{@render header()}</header>
  <section class="instruments">
    <canvas bind:this={levelCanvas} aria-label="Lautstärke"></canvas>
    <div class="clock">
      <div class="title">LANG</div>
      <div class="seconds" data-testid="seconds">{seconds}</div>
      <div class="unit">Sekunden</div>
      {#if records.long !== null}<div class="record">Rekord {CATEGORIES.long.format(records.long)}</div>{/if}
      <div class={['warning', { on: clipped }]}>Zu nah am Mikro!</div>
    </div>
    <canvas bind:this={pitchCanvas} aria-label="Tonhöhe"></canvas>
  </section>
  <canvas class="timeline" bind:this={timelineCanvas} aria-label="Verlauf des Kreischens"></canvas>
  {#if footer}<footer>{@render footer()}</footer>{/if}
  <canvas class="glass" bind:this={glassCanvas} aria-hidden="true"></canvas>
</main>

<style>
  .dashboard {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 1rem 1.5rem;
    gap: 0.6rem;
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 4.6rem;
  }
  .instruments {
    flex: 5 1 0;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 17rem 1fr;
  }
  .instruments canvas {
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
  .clock {
    align-self: center;
    text-align: center;
    font-weight: 800;
    color: var(--long);
    font-size: 2rem;
  }
  .seconds {
    font: 900 6.2rem/1.05 var(--numbers);
    letter-spacing: -0.04em;
    color: var(--ink);
  }
  .record {
    color: var(--gold);
    font-size: 1.6rem;
  }
  .warning {
    margin-top: 0.6rem;
    border-radius: 1rem;
    background: var(--hot);
    color: #fff;
    font-size: 1.5rem;
    visibility: hidden;
  }
  .warning.on {
    visibility: visible;
  }
  .timeline {
    flex: 3 1 0;
    min-height: 0;
    width: 100%;
  }
  footer {
    display: flex;
    align-items: center;
    gap: 1.2rem;
  }
  .glass {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  @media (orientation: portrait) {
    .instruments {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: auto minmax(0, 1fr);
    }
    .clock {
      grid-column: 1 / -1;
      grid-row: 1;
    }
  }
  /* Phones: too narrow for the button beside the text, so it gets a line of its own above. */
  @media (max-width: 700px) and (min-height: 560px) {
    header {
      flex-direction: column;
      gap: 0.6rem;
      min-height: 8.6rem;
    }
    .instruments {
      flex-grow: 8;
    }
  }
  @media (max-height: 559px) {
    .dashboard {
      padding-block: 0.5rem;
      gap: 0.3rem;
    }
    header {
      min-height: 3.6rem;
    }
    .instruments {
      flex-grow: 7;
    }
    .clock {
      font-size: 1.4rem;
      line-height: 1.1;
    }
    .seconds {
      font-size: 4.4rem;
    }
    .record,
    .warning {
      font-size: 1.2rem;
    }
    .warning {
      margin-top: 0.2rem;
    }
  }
  @media (orientation: landscape) and (max-height: 559px) {
    .instruments {
      grid-template-columns: 1fr 13rem 1fr;
      grid-template-rows: minmax(0, 1fr);
    }
  }
</style>
