<script lang="ts">
  import Pause from '~icons/lucide/pause'
  import brokenHeart from '~icons/fluent-emoji/broken-heart?raw'
  import { untrack } from 'svelte'
  import { iconUrl } from './art'
  import { animate } from '../ui/canvas'
  import Message from '../ui/Message.svelte'
  import { randomFrom } from './random'
  import type { ArcadeSession } from './session.svelte'
  import { prepareStage } from './stage'
  import { STEP_S, type GameDefinition, type Hud } from './types'
  import VoiceMeter from './VoiceMeter.svelte'

  let { session, definition }: { session: ArcadeSession; definition: GameDefinition } = $props()

  /** The last picture stays for a moment, so that everybody sees how it ended. */
  const END_S = 1.6
  const RESUME_S = 1.8

  const best = untrack(() => session.best(definition.id))
  const running = untrack(() =>
    definition.create({ random: randomFrom(Math.floor(Math.random() * 2 ** 32)), best, sound: session.sounds.play, note: session.sounds.note }),
  )
  // For simulated players in the real frame.
  if (import.meta.env.DEV) Object.assign(window, { runningGame: running })
  let canvas: HTMLCanvasElement

  function resume() {
    paused = false
    resumeS = RESUME_S
  }
  let topHeight = $state(0)
  let bottomHeight = $state(0)
  let hud = $state.raw<Hud>(running.hud)
  // The app may have gone to the background during the countdown.
  let paused = $state(document.hidden)
  /** After a pause everybody gets a moment to be ready again. */
  let resumeS = $state(0)
  let hurt = $state(0)

  $effect(() => {
    let time = 0
    let rest = 0
    let ended = 0
    return animate((elapsedS) => {
      if (!paused && resumeS > 0) resumeS -= elapsedS
      else if (!paused) {
        time += elapsedS
        for (rest += elapsedS; rest >= STEP_S; rest -= STEP_S) running.update(STEP_S, session.voice)
        if (running.result) ended += elapsedS
      }
      const next = { ...running.hud }
      if ((next.hearts?.left ?? 0) < (hud.hearts?.left ?? 0)) hurt++
      hud = next
      const stage = prepareStage(canvas, time, { top: topHeight, bottom: bottomHeight })
      running.draw(stage)
      if (running.result && ended >= END_S) session.finish(definition, running.result)
    })
  })
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && !paused && (event.preventDefault(), (paused = true))} />
<svelte:document onvisibilitychange={() => document.hidden && (paused = true)} />

<main class="arcade" style:--color={definition.color}>
  <canvas bind:this={canvas} aria-label={definition.title}></canvas>
  <header bind:clientHeight={topHeight}>
    <div class="line">
      <button class="button pause" aria-label="Pause" onclick={() => (paused = true)}><Pause /></button>
      <div class="score" data-testid="score">
        <strong>{hud.score}</strong> <span>{definition.unit}</span>
        {#if best !== null}<small>Rekord {best}</small>{/if}
      </div>
      <div class="side">
        {#if hud.hearts}
          {#key hurt}
            <span class={['hearts', { hurt }]} role="img" aria-label="{hud.hearts.left} von {hud.hearts.max} Leben">
              {#each { length: hud.hearts.max }, i}<span class={{ lost: i >= hud.hearts.left }}>♥</span>{/each}
              {#if hurt}<img src={iconUrl(brokenHeart)} alt="" />{/if}
            </span>
          {/key}
        {/if}
        {#if hud.timeS !== undefined}<span class={['time', { short: hud.timeS <= 5 }]}>{Math.ceil(Math.max(0, hud.timeS))}</span>{/if}
      </div>
    </div>
    {#if hud.progress !== undefined}
      <div class="progress"><div style:transform="scaleX({Math.max(0, Math.min(1, hud.progress))})"></div></div>
    {/if}
  </header>
  {#if resumeS > 0 && !paused}
    {#key Math.ceil((resumeS / RESUME_S) * 3)}<div class="banner info">{Math.ceil((resumeS / RESUME_S) * 3)}</div>{/key}
  {:else if hud.banner}
    {#key hud.banner.text}<div class={['banner', hud.banner.tone]} style:top="{(hud.banner.at ?? 0.34) * 100}%" role="status">{hud.banner.text}</div>{/key}
  {/if}
  <footer bind:clientHeight={bottomHeight}>
    <!-- The line keeps its place without a hint, so the picture above never jumps. -->
    <p>{hud.hint ?? ''}</p>
    <VoiceMeter voice={session.voice} pitched={definition.controls.some(({ voice }) => voice === 'high' || voice === 'low')} />
  </footer>
</main>

{#if paused}
  <Message text="Pause" onclose={resume}>
    <button class="button primary" onclick={resume}>Weiter</button>
    <button class="button" onclick={session.menu}>Anderes Spiel</button>
  </Message>
{/if}

<style>
  main {
    position: relative;
    height: 100%;
    overflow: hidden;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  header,
  footer {
    position: absolute;
    left: 0;
    right: 0;
    padding: 0.8rem 1.5rem;
  }
  header {
    top: 0;
  }
  footer {
    bottom: 0;
    display: grid;
    gap: 0.4rem;
  }
  .line {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1rem;
  }
  .pause {
    justify-self: start;
    padding: 0 1.1rem;
    font-size: 1.8rem;
  }
  .score {
    text-align: center;
    font-size: 1.8rem;
    font-weight: 800;
    white-space: nowrap;
    text-shadow: 0 0 0.6rem #000;
  }
  .score strong {
    margin-right: 0.4rem;
    font: 900 3.4rem/1 var(--numbers);
  }
  .score small {
    display: block;
    font-size: 1.3rem;
    color: var(--gold);
  }
  .side {
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 1.2rem;
    text-shadow: 0 0 0.6rem #000;
  }
  .hearts {
    font-size: 2.6rem;
    line-height: 1;
    color: var(--hot);
    white-space: nowrap;
  }
  .hearts {
    position: relative;
  }
  .hearts.hurt {
    animation: shake 0.5s;
  }
  /* The same in every game: one heart breaks and falls down. */
  .hearts img {
    position: absolute;
    right: 0;
    top: 100%;
    width: 8rem;
    opacity: 0;
    animation: break 1.3s ease-in;
  }
  @keyframes shake {
    25% {
      transform: translateX(-0.8rem) scale(1.25);
    }
    60% {
      transform: translateX(0.6rem) scale(1.15);
    }
  }
  @keyframes break {
    0% {
      opacity: 1;
      transform: scale(0.3);
    }
    20%,
    65% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
      transform: translateY(5rem) rotate(20deg);
    }
  }
  .lost {
    color: rgb(150 170 255 / 0.3);
  }
  .time {
    font: 900 3rem/1 var(--numbers);
  }
  .time.short {
    color: var(--hot);
  }
  .progress {
    height: 0.8rem;
    margin-top: 0.5rem;
    border-radius: 1rem;
    background: rgb(150 170 255 / 0.22);
    overflow: hidden;
  }
  .progress div {
    height: 100%;
    background: var(--color);
    transform-origin: left;
  }
  .banner {
    position: absolute;
    left: 50%;
    top: 34%;
    width: max-content;
    max-width: 94%;
    padding: 0.2rem 3rem;
    border: 0.35rem solid #fff;
    border-radius: 5rem;
    font-size: min(4.4rem, 8vw);
    font-weight: 800;
    line-height: 1.25;
    text-align: center;
    transform: translate(-50%, -50%);
    animation: pop 0.25s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  .go {
    background: var(--long);
    color: #10200a;
  }
  .stop {
    background: #e3161f;
  }
  .next {
    background: var(--gold);
    color: #241c00;
  }
  .info {
    background: var(--panel-light);
  }
  @keyframes pop {
    from {
      transform: translate(-50%, -50%) scale(0.5);
      opacity: 0;
    }
  }
  footer p {
    min-height: 1lh;
    text-align: center;
    font-size: 1.8rem;
    font-weight: 800;
    text-shadow: 0 0 0.6rem #000;
  }
  @media (max-width: 600px), (max-height: 559px) {
    header,
    footer {
      padding-block: 0.5rem;
    }
    .score strong {
      font-size: 2.6rem;
    }
    .score {
      font-size: 1.4rem;
    }
    .hearts {
      font-size: 2rem;
    }
    .time {
      font-size: 2.4rem;
    }
    footer p {
      font-size: 1.5rem;
    }
  }
  @media (max-width: 600px) {
    footer p {
      min-height: 2lh;
      align-content: end;
    }
  }
</style>
