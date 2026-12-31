<script lang="ts">
  import loudspeaker from '~icons/fluent-emoji/loudspeaker?raw'
  import shush from '~icons/fluent-emoji/shushing-face?raw'
  import ArrowLeft from '~icons/lucide/arrow-left'
  import { animate } from '../ui/canvas'
  import { iconUrl } from './art'
  import type { ArcadeSession } from './session.svelte'
  import type { GameDefinition } from './types'

  let { session, definition }: { session: ArcadeSession; definition: GameDefinition } = $props()

  const START_S = 0.35
  /** What to do with the voice, as a picture for children who cannot read yet. */
  const PICTURE = { loud: loudspeaker, quiet: shush, silent: shush, scream: loudspeaker }
  const SIGN = { high: '▲', low: '▼', long: '▬', short: '●' }
  const VOICE = { loud: 'LAUT', quiet: 'LEISE', silent: 'STILL', high: 'HOCH', low: 'TIEF', long: 'LANG', short: 'KURZ', scream: 'KREISCHEN' }
  const COLOR = {
    loud: 'var(--loud)',
    quiet: 'var(--loud)',
    silent: 'var(--muted)',
    high: 'var(--high)',
    low: 'var(--high)',
    long: 'var(--long)',
    short: 'var(--long)',
    scream: 'var(--gold)',
  }
  const best = $derived(session.best(definition.id))

  let progress = $state(0)
  $effect(() => {
    const { voice } = session
    let ready = false
    let screamedS = 0
    return animate((elapsedS) => {
      // The scream that chose the game must have ended.
      ready ||= !voice.screaming && voice.silentS >= 0.6
      // Only a steady tone counts, so nobody starts the game by laughing or talking.
      if (!voice.screaming) screamedS = 0
      else if (ready) screamedS = Math.max(0, screamedS + (voice.steady ? elapsedS : -elapsedS))
      progress = Math.min(1, screamedS / START_S)
      if (progress === 1) session.start(definition)
    })
  })
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && session.menu()} />

<main class="arcade" style:--color={definition.color}>
  <header>
    <button class="button" onclick={session.menu}><ArrowLeft /> Zurück</button>
    <span class="players">{definition.players}</span>
  </header>
  <div class="about">
    <img class="icon" src={iconUrl(definition.icon)} alt="" />
    <div class="text">
      <h1 tabindex="-1">{definition.title}</h1>
      <p class="goal">
        {definition.goal}
        {#if definition.players === 'Reihum'}<strong>Nur ein Kind kreischt, die anderen sind still.</strong>{/if}
      </p>
      <ul>
        {#each definition.controls as { voice, text, picture } (text)}
          <li>
            <span class="pair" style:color={COLOR[voice]} aria-hidden="true">
              {#if voice in SIGN}{SIGN[voice as keyof typeof SIGN]}{:else}<img src={iconUrl(PICTURE[voice as keyof typeof PICTURE])} alt="" />{/if}
              {#if picture}<img src={iconUrl(picture)} alt="" />{/if}
            </span>
            <span><strong style:color={COLOR[voice]}>{VOICE[voice]}</strong> {text}</span>
          </li>
        {/each}
      </ul>
      {#if best !== null}<p class="best">Rekord: {best} {definition.unit}</p>{/if}
    </div>
  </div>
  <button class="go" style:--progress={progress} onclick={() => session.start(definition)}>
    {definition.players === 'Reihum' ? 'Kreisch, wenn du bereit bist!' : 'Kreischt, wenn ihr bereit seid!'}
  </button>
</main>

<style>
  main {
    min-height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.2rem 1.5rem;
  }
  header {
    align-self: stretch;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .players {
    padding: 0.4rem 1.6rem;
    border-radius: 2rem;
    border: 0.2rem solid var(--color);
    font-size: 1.5rem;
    font-weight: 800;
  }
  .about {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3rem;
  }
  .icon {
    width: 18rem;
    filter: drop-shadow(0 0 2rem var(--color));
  }
  .text {
    display: grid;
    gap: 1rem;
    max-width: 44rem;
  }
  h1 {
    font: 900 3.4rem/1.1 var(--numbers);
    color: var(--color);
  }
  .goal {
    font-size: 2.2rem;
  }
  .goal strong {
    display: block;
    font-size: 0.8em;
    color: var(--color);
  }
  ul {
    display: grid;
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 2rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 1.2rem;
    padding: 0.4rem 1.4rem;
    border-radius: 1.2rem;
    background: var(--panel);
  }
  .pair {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 1.8em;
    line-height: 1;
  }
  .pair img {
    width: 1.4em;
    height: 1.4em;
  }
  li strong {
    margin-right: 0.8rem;
    font: 900 1.8rem var(--numbers);
  }
  .best {
    font-size: 1.6rem;
    color: var(--gold);
  }
  .go {
    padding: 0.8rem 3rem;
    border: 0.35rem solid #fff;
    border-radius: 6rem;
    background: linear-gradient(90deg, var(--gold) calc(var(--progress) * 100%), #e3361f calc(var(--progress) * 100%));
    font-size: 2.6rem;
    font-weight: 800;
    text-shadow: 0 0 0.6rem rgb(0 0 0 / 0.5);
  }
  @media (max-width: 700px) and (min-height: 560px), (max-width: 600px), (max-width: 1100px) and (orientation: portrait) {
    .about {
      flex-direction: column;
      gap: 1rem;
    }
    .icon {
      width: 12rem;
    }
    h1 {
      font-size: min(2.8rem, 8vw);
      text-align: center;
    }
    .goal,
    .best {
      font-size: 1.7rem;
      text-align: center;
    }
    ul {
      font-size: 1.6rem;
    }
    li strong {
      font-size: 1.5rem;
    }
    .go {
      width: 100%;
      padding-inline: 1rem;
      font-size: min(2rem, 5.6vw);
    }
  }
  @media (min-width: 601px) and (max-height: 559px) {
    main {
      padding-block: 0.6rem;
      gap: 0.4rem;
    }
    .icon {
      width: 11rem;
    }
    .text {
      gap: 0.4rem;
    }
    h1 {
      font-size: 2.2rem;
    }
    .goal {
      font-size: 1.5rem;
    }
    ul {
      gap: 0.3rem;
      font-size: 1.4rem;
    }
    li {
      padding-block: 0.1rem;
    }
    li strong {
      font-size: 1.3rem;
    }
    .best {
      font-size: 1.3rem;
    }
    .go {
      padding-block: 0.3rem;
      font-size: 1.9rem;
    }
  }
</style>
