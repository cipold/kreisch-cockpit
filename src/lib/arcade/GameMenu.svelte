<script lang="ts">
  import ArrowLeft from '~icons/lucide/arrow-left'
  import { iconUrl } from './art'
  import { ScreamChoice } from './choice.svelte'
  import { GAMES } from './games'
  import type { ArcadeSession } from './session.svelte'

  let { session }: { session: ArcadeSession } = $props()

  const choice = new ScreamChoice(GAMES.length)
  const shown = $derived(choice.selected === null ? null : GAMES[choice.selected]!)
  $effect(() => choice.run(session.voice, (item) => session.choose(GAMES[item]!)))

  let buttons = $state<HTMLButtonElement[]>([])
  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') return session.leave()
    // The keyboard replaces the voice in development.
    if (import.meta.env.DEV && location.search.includes('tastatur')) return
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]
    if (!by) return
    event.preventDefault()
    choice.step(by)
    buttons[Math.max(0, Math.min(GAMES.length - 1, (choice.selected ?? (by > 0 ? -1 : GAMES.length)) + by))]?.focus()
  }
</script>

<svelte:window {onkeydown} />

<main class="arcade" style:--count={GAMES.length}>
  <header>
    <button class="button" onclick={() => session.leave()}><ArrowLeft /> Zurück</button>
    <h1 tabindex="-1">Spiele</h1>
  </header>

  <p class={['call', { armed: choice.armed || choice.confirmation > 0 }]} role="status">
    {#if choice.confused}
      Nur ein Kind kreischt, die anderen sind still!
    {:else if shown && choice.tooShort}
      Fast! Kreisch ein bisschen länger: {shown.short}!
    {:else if shown && (choice.armed || choice.confirmation > 0)}
      Nochmal genauso kreischen: {shown.short}!
    {:else if shown}
      {shown.short}? Dann kurz still sein!
    {:else}
      Kreisch tief oder hoch, oder tipp auf ein Spiel!
    {/if}
  </p>

  <div class="choice">
    <ol>
      {#each GAMES as definition, i (definition.id)}
        <li style:--step={i} style:--color={definition.color}>
          <button
            bind:this={buttons[i]}
            class={['card', { selected: i === choice.selected, other: choice.selected !== null && i !== choice.selected }]}
            style:--confirmed={i === choice.selected ? choice.confirmation : 0}
            onclick={() => session.choose(definition)}
          >
            <img src={iconUrl(definition.icon)} alt="" />
            <span class="title">{definition.short}</span>
          </button>
        </li>
      {/each}
    </ol>
    <div class="scale" aria-hidden="true">
      <div class="line"><div class={['dot', { screaming: choice.screaming }]} style:--pitch={choice.pitch}></div></div>
      <span>TIEF</span>
      <span class="top">HOCH</span>
    </div>
  </div>

  <p class="goal">{shown ? `${shown.players}: ${shown.goal}` : ''}</p>
</main>

<style>
  main {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    padding: 1.2rem 1.5rem;
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: center;
    gap: 2rem;
  }
  h1 {
    font: 900 2.6rem/1.1 var(--numbers);
    color: var(--gold);
  }
  .call {
    align-self: center;
    padding: 0.4rem 2.4rem;
    border-radius: 3rem;
    font-size: 2.4rem;
    font-weight: 800;
    text-align: center;
    text-wrap: balance;
  }
  .call.armed {
    background: var(--long);
    color: #10200a;
  }
  .choice {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1rem;
  }
  ol {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(var(--count), minmax(0, 1fr));
    max-height: 48rem;
    gap: 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* The cards are stairs: the higher the scream, the higher the step. */
  li {
    min-height: 0;
    padding-top: calc((var(--count) - 1 - var(--step)) * 1.4rem);
    padding-bottom: calc(var(--step) * 1.4rem);
  }
  .card {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.8rem;
    padding: 0.6rem;
    border: 0.35rem solid var(--color);
    border-radius: 1.8rem;
    background: linear-gradient(0deg, var(--color) calc(var(--confirmed, 0) * 100%), var(--panel) calc(var(--confirmed, 0) * 100%));
    transition:
      transform 0.15s,
      opacity 0.15s;
  }
  .card.selected {
    transform: scale(1.05);
    box-shadow: 0 0 2.5rem var(--color);
    z-index: 1;
  }
  .card.other {
    opacity: 0.55;
  }
  .card:focus-visible {
    outline-offset: 0.4rem;
  }
  img {
    width: min(100%, 9rem);
    min-height: 0;
    flex: 0 1 auto;
    object-fit: contain;
  }
  .title {
    font-size: 1.8rem;
    font-weight: 800;
    line-height: 1.1;
    max-width: 100%;
    text-shadow: 0 0 0.5rem #000;
  }
  /* Exactly as long as the row of cards: the dot is always at the card it points to. */
  .scale {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.7rem;
    font: 900 1.4rem var(--numbers);
    color: var(--high);
  }
  .line {
    position: relative;
    flex: 0 0 100%;
    height: 1rem;
    border-radius: 1rem;
    background: linear-gradient(90deg, rgb(255 79 176 / 0.2), rgb(255 79 176 / 0.8));
  }
  .dot {
    position: absolute;
    left: calc(var(--pitch) * 100%);
    top: 50%;
    width: 2.4rem;
    height: 2.4rem;
    margin: -1.2rem;
    border-radius: 50%;
    background: var(--muted);
    opacity: 0.5;
  }
  .dot.screaming {
    background: #fff;
    box-shadow: 0 0 1.6rem 0.4rem var(--high);
    opacity: 1;
  }
  .goal {
    min-height: 2.4rem;
    text-align: center;
    font-size: 1.8rem;
  }
  /* Narrow screens: a ladder with the high screams at the top. */
  @media (max-width: 700px) and (min-height: 560px), (max-width: 600px), (max-width: 1100px) and (orientation: portrait) {
    main {
      --picture: clamp(2rem, calc((100vh - 26rem) / var(--count)), 4.4rem);
      height: auto;
      min-height: 100%;
    }
    .call {
      min-height: 5.4rem;
      display: grid;
      place-content: center;
      padding-inline: 1.6rem;
      border-radius: 2rem;
      font-size: min(1.9rem, 5.4vw);
    }
    .choice {
      flex-direction: row;
      padding-block: 1.4rem;
    }
    ol {
      display: flex;
      flex-direction: column-reverse;
      max-height: none;
      min-width: 0;
      gap: 0.5rem;
    }
    li {
      flex: 1;
      display: grid;
      min-height: calc(var(--picture) + 0.9rem);
      padding: 0;
    }
    .card {
      flex-direction: row;
      justify-content: flex-start;
      gap: 1.2rem;
      padding: 0.2rem 1.2rem;
      border-width: 0.25rem;
      border-radius: 1.2rem;
      background: linear-gradient(90deg, var(--color) calc(var(--confirmed, 0) * 100%), var(--panel) calc(var(--confirmed, 0) * 100%));
    }
    .card.selected {
      transform: scale(1.02);
    }
    img {
      width: 4.4rem;
      height: var(--picture);
    }
    .scale {
      position: relative;
      margin-inline: 1rem;
      font-size: 1rem;
    }
    .scale span {
      position: absolute;
      left: 50%;
      top: calc(100% + 0.3rem);
      transform: translateX(-50%);
    }
    .scale .top {
      top: auto;
      bottom: calc(100% + 0.3rem);
    }
    .line {
      flex: none;
      height: 100%;
      width: 1rem;
      background: linear-gradient(0deg, rgb(255 79 176 / 0.2), rgb(255 79 176 / 0.8));
    }
    .dot {
      left: 50%;
      top: calc((1 - var(--pitch)) * 100%);
    }
    .goal {
      min-height: 4.6rem;
      font-size: 1.5rem;
    }
  }
  @media (min-width: 601px) and (max-height: 559px) {
    main {
      padding-block: 0.6rem;
      gap: 0.4rem;
    }
    h1 {
      font-size: 2rem;
    }
    .call {
      padding-block: 0.1rem;
      font-size: 1.7rem;
    }
    .choice {
      gap: 0.6rem;
    }
    li {
      padding-top: calc((var(--count) - 1 - var(--step)) * 0.5rem);
      padding-bottom: calc(var(--step) * 0.5rem);
    }
    .title {
      font-size: 1.3rem;
    }
    .goal {
      min-height: 1.8rem;
      font-size: 1.4rem;
    }
  }
</style>
