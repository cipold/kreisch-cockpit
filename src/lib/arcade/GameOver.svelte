<script lang="ts">
  import confetti from 'canvas-confetti'
  import { onMount } from 'svelte'
  import star from '~icons/fluent-emoji/star?raw'
  import Emoji from '../ui/Emoji.svelte'
  import { iconUrl } from './art'
  import { ScreamChoice } from './choice.svelte'
  import { starsFor } from './records'
  import type { ArcadeSession } from './session.svelte'
  import type { GameDefinition, GameResult } from './types'

  let { session, definition, result, record }: { session: ArcadeSession; definition: GameDefinition; result: GameResult; record: boolean } = $props()

  const stars = $derived(starsFor(result.score, definition.stars))
  const next = $derived(definition.stars[stars])
  // From low to high, like everything that is chosen by screaming.
  const options = $derived([
    { voice: 'TIEF', text: 'Anderes Spiel', action: session.menu },
    { voice: 'HOCH', text: 'Nochmal!', action: () => session.start(definition) },
  ])
  const choice = new ScreamChoice(2)
  $effect(() => choice.run(session.voice, (item) => options[item]!.action()))

  onMount(() => {
    if (!record) return
    const colors = ['#19e3ff', '#ff4fb0', '#b4ff3d', '#ffd60a', '#ff4a2e']
    void confetti({ particleCount: 180, spread: 100, startVelocity: 55, origin: { y: 0.7 }, colors, scalar: 1.4, disableForReducedMotion: true })
  })
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && session.menu()} />

<main class="arcade" style:--color={definition.color}>
  <h1 tabindex="-1">{definition.title}</h1>
  <div class="stars" role="img" aria-label="{stars} von 3 Sternen">
    {#each { length: 3 }, i}<img class={{ missing: i >= stars }} style:--delay="{i * 0.25}s" src={iconUrl(star)} alt="" />{/each}
  </div>
  <div class="result">
    <p class="score"><strong data-testid="final-score">{result.score}</strong> {definition.unit}</p>
    <p class="text">{result.text}</p>
    {#if record}
      <p class="record"><Emoji name="trophy" /> Neuer Rekord!</p>
    {:else if next !== undefined}
      <p class="muted">Nächster Stern ab {next} {definition.unit}</p>
    {/if}
  </div>
  <div class="options">
    {#each options as { voice, text, action }, i (voice)}
      <button class={['option', { selected: i === choice.selected }]} style:--confirmed={i === choice.selected ? choice.confirmation : 0} onclick={action}>
        <small>{voice} kreischen</small>
        {text}
      </button>
    {/each}
  </div>
  <p class="hint" role="status">
    {choice.confused
      ? 'Nur ein Kind kreischt!'
      : choice.tooShort
        ? 'Fast! Noch ein bisschen länger!'
        : choice.armed
          ? 'Nochmal genauso kreischen!'
          : 'Kreischt tief oder hoch, oder tippt.'}
  </p>
</main>

<style>
  main {
    min-height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-evenly;
    gap: 0.6rem;
    padding: 1.2rem 1.5rem;
    text-align: center;
  }
  h1 {
    font: 900 2.6rem/1.1 var(--numbers);
    color: var(--color);
  }
  .stars {
    display: flex;
    gap: 1rem;
  }
  img {
    width: 9rem;
    animation: pop 0.4s var(--delay) cubic-bezier(0.2, 1.6, 0.4, 1) backwards;
  }
  img:nth-child(2) {
    translate: 0 -1rem;
  }
  .missing {
    filter: grayscale(1) brightness(0.4);
    opacity: 0.5;
  }
  .result {
    display: grid;
    gap: 0.4rem;
    justify-items: center;
  }
  .score {
    font-size: 2.6rem;
    font-weight: 800;
  }
  .score strong {
    font: 900 6rem/1 var(--numbers);
  }
  .text {
    font-size: 2.2rem;
    text-wrap: balance;
  }
  .record {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.2rem 2rem;
    border-radius: 2rem;
    background: var(--gold);
    color: #241c00;
    font-size: 2.2rem;
    font-weight: 800;
  }
  .muted,
  .hint {
    font-size: 1.6rem;
    color: var(--muted);
  }
  .options {
    width: min(100%, 60rem);
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.6rem;
  }
  .option {
    display: grid;
    padding: 0.8rem 1rem 1rem;
    border: 0.35rem solid var(--high);
    border-radius: 1.8rem;
    background: linear-gradient(90deg, #b32a77 calc(var(--confirmed) * 100%), var(--panel) calc(var(--confirmed) * 100%));
    font-size: 2.6rem;
    font-weight: 800;
    line-height: 1.15;
  }
  .option small {
    font-size: 1.5rem;
    color: var(--high);
  }
  .option.selected {
    box-shadow: 0 0 2rem var(--high);
  }
  .option.selected small {
    color: #fff;
  }
  @keyframes pop {
    from {
      transform: scale(0) rotate(-40deg);
    }
  }
  @media (max-width: 600px) {
    img {
      width: 7rem;
    }
    .option {
      font-size: 1.9rem;
    }
    .option small {
      font-size: 1.2rem;
    }
    .options {
      gap: 0.8rem;
    }
    .text {
      font-size: 1.8rem;
    }
  }
  @media (max-height: 559px) {
    main {
      padding-block: 0.5rem;
      gap: 0.2rem;
    }
    h1 {
      font-size: 1.8rem;
    }
    img {
      width: 5rem;
    }
    img:nth-child(2) {
      translate: 0 -0.3rem;
    }
    .score strong {
      font-size: 3.4rem;
    }
    .score,
    .option {
      font-size: 1.8rem;
    }
    .text {
      font-size: 1.6rem;
    }
    .record {
      font-size: 1.5rem;
    }
    .option {
      padding-block: 0.3rem 0.4rem;
    }
    .muted,
    .hint,
    .option small {
      font-size: 1.2rem;
    }
  }
</style>
