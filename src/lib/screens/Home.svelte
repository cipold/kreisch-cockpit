<script lang="ts">
  import Maximize from '~icons/lucide/maximize'
  import PlayIcon from '~icons/lucide/play'
  import Settings from '~icons/lucide/settings'
  import { game } from '../game/game.svelte'
  import { CATEGORY_LIST, LIST_LENGTH, playerKey, topList } from '../game/leaderboard'
  import Avatar from '../ui/Avatar.svelte'
  import Emoji from '../ui/Emoji.svelte'

  let { highlight }: { highlight?: string } = $props()

  const HOLD_MS = 1500
  const ICONS = { loud: 'loudspeaker', high: 'musical-notes', long: 'stopwatch' }
  const lists = $derived(CATEGORY_LIST.map((category) => ({ category, list: topList(game.entries, category) })))
  const listed = $derived(lists.flatMap(({ list }) => list.map(({ entry }) => entry)))
  /** The scream just saved, when it is in no list. */
  const unlisted = $derived(listed.some(({ id }) => id === highlight) ? undefined : game.entries.find(({ id }) => id === highlight))
  const hasBetter = $derived(unlisted !== undefined && listed.some(({ name }) => playerKey(name) === playerKey(unlisted.name)))

  let holding = $state(false)
  let timer: ReturnType<typeof setTimeout>
  function hold() {
    holding = true
    timer = setTimeout(() => (game.screen = { name: 'admin' }), HOLD_MS)
  }
  function release() {
    holding = false
    clearTimeout(timer)
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.()
  }
</script>

<main>
  <header>
    <h1>Kreisch-Cockpit</h1>
    <div class="tools">
      {#if holding}<span>Weiter gedrückt halten …</span>{/if}
      {#if document.fullscreenEnabled}
        <button class="tool" aria-label="Vollbild" onclick={toggleFullscreen}><Maximize /></button>
      {/if}
      <!-- Held down, so that children do not open it by accident. -->
      <button
        class={['tool', { holding }]}
        aria-label="Betreuer-Menü (gedrückt halten)"
        onpointerdown={hold}
        onpointerup={release}
        onpointerleave={release}
        onpointercancel={release}
        onkeydown={(event) => event.key === 'Enter' && !event.repeat && hold()}
        onkeyup={release}
        oncontextmenu={(event) => event.preventDefault()}
      >
        <Settings />
      </button>
    </div>
  </header>

  <div class="lists">
    {#each lists as { category, list } (category.key)}
      <section class={category.key}>
        <h2><Emoji name={ICONS[category.key]} /> {category.title}</h2>
        <ol>
          {#each { length: LIST_LENGTH }, i}
            {const item = $derived(list[i])}
            <li>
              {#if item}
                <button
                  class={['row', { highlight: item.entry.id === highlight }]}
                  aria-label="Platz {i + 1}: {item.entry.name}, {category.format(item.value)} {category.unit}, anhören"
                  onclick={() => game.replay(item.entry)}
                >
                  <span class="rank">{i + 1}</span>
                  <span class="animal">
                    <Avatar picture={game.gifOf(item.entry) ?? game.latestGifOf(item.entry.name)} icon={game.playerOf(item.entry.name)!.animal.icon} />
                  </span>
                  <span class="text">
                    <span class="name">{item.entry.name}</span>
                    <span class="value">{category.format(item.value)} <small>{category.unit}</small> <span class="listen"><PlayIcon /></span></span>
                  </span>
                </button>
              {:else}
                <div class="row empty"><span class="rank">{i + 1}</span></div>
              {/if}
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  </div>

  <footer>
    {#if unlisted}
      <p>Super gekreischt, {unlisted.name}! {hasBetter ? 'Aber du warst schon mal noch besser.' : 'Für die Top 5 hat es noch nicht gereicht.'}</p>
    {/if}
    <div class="buttons">
      <button class="start" onclick={() => game.start()}>START</button>
      <button class="games" onclick={() => (game.screen = { name: 'arcade' })}><Emoji name="video-game" /> SPIELE</button>
    </div>
  </footer>
</main>

<style>
  main {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 0.8rem 1.5rem 1.2rem;
    gap: 0.8rem;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h1 {
    font: 900 2.6rem/1.1 var(--numbers);
    color: var(--gold);
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--muted);
    font-size: 1.3rem;
  }
  .tool {
    display: grid;
    place-items: center;
    width: 3.6rem;
    height: 3.6rem;
    font-size: 1.8rem;
    border-radius: 50%;
    touch-action: none;
  }
  .holding {
    background: var(--panel-light);
    color: var(--ink);
  }
  .lists {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1.2rem;
  }
  section {
    --color: var(--loud);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    padding: 0.5rem 0.8rem 0.8rem;
    border-radius: 1.6rem;
    background: var(--panel);
    border-top: 0.5rem solid var(--color);
  }
  .high {
    --color: var(--high);
  }
  .long {
    --color: var(--long);
  }
  h2 {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.7rem;
    margin-bottom: 0.6rem;
    font-size: 2.1rem;
    font-weight: 800;
    color: var(--color);
  }
  ol {
    flex: 1;
    min-height: 0;
    display: grid;
    /* minmax(0, …): a long name is shortened instead of widening the row. */
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: repeat(5, minmax(0, 7.5rem));
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    min-height: 0;
    display: flex;
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0 0.7rem;
    border-radius: 0.9rem;
    background: var(--panel-light);
    font-size: 2.2rem;
    text-align: left;
  }
  .row.empty {
    background: rgb(28 40 96 / 0.35);
    color: var(--muted);
  }
  .rank {
    width: 2rem;
    text-align: center;
    font: 900 1.7rem var(--numbers);
  }
  /* Medals: polished metal with a gleam that runs across. Gold shines most and most often, bronze least. */
  li:nth-child(-n + 3) .row:not(.empty) {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    background: linear-gradient(170deg, var(--light), var(--metal) 45%, var(--dark) 55%, var(--metal));
    box-shadow:
      inset 0 0.15rem 0 rgb(255 255 255 / var(--shine)),
      0 0 var(--glow) var(--metal);
    color: var(--text);
  }
  /* Behind the text, so that names stay readable while it passes. */
  li:nth-child(-n + 3) .row:not(.empty)::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(105deg, transparent 35%, rgb(255 255 255 / var(--shine)) 50%, transparent 65%);
    transform: translateX(-100%);
    animation: gleam var(--pause) var(--delay, 0s) infinite;
  }
  li:nth-child(1) {
    --light: #fff3a8;
    --metal: #ffc91f;
    --dark: #f0a800;
    --text: #2e1e00;
    --shine: 0.95;
    --glow: 1.6rem;
    --pause: 3s;
  }
  li:nth-child(2) {
    --light: #eef2fb;
    --metal: #b9c3da;
    --dark: #9aa6c2;
    --text: #131a33;
    --shine: 0.7;
    --glow: 0.7rem;
    --pause: 5s;
  }
  li:nth-child(3) {
    --light: #e0a274;
    --metal: #c47f4c;
    --dark: #b06c3a;
    --text: #241000;
    --shine: 0.4;
    --glow: 0rem;
    --pause: 8s;
  }
  /* One list after the other. */
  .high {
    --delay: 0.25s;
  }
  .long {
    --delay: 0.5s;
  }
  .animal {
    font-size: 3.6rem;
    display: flex;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
  }
  .name {
    font-size: 2.1rem;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .value {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font: 900 1.3rem/1.2 var(--numbers);
    white-space: nowrap;
  }
  small {
    font:
      600 1rem 'Baloo 2',
      sans-serif;
  }
  /* In the line of the value, so it never covers a long name. On a touch screen a tap on the row plays the scream. */
  .listen {
    display: flex;
    margin-left: auto;
    font-size: 1.8rem;
    color: var(--text, var(--color));
    opacity: 0;
  }
  .row:focus-visible .listen {
    opacity: 1;
  }
  @media (hover: hover) {
    .row:hover .listen {
      opacity: 1;
    }
  }
  .highlight {
    outline: 0.25rem solid var(--ink);
    animation: glow 0.7s 8 alternate;
  }
  footer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4rem;
    font-size: 1.6rem;
  }
  .start {
    padding: 0.2rem 7rem;
    border-radius: 6rem;
    border: 0.45rem solid #fff;
    background: linear-gradient(#ff7a45, #e3161f);
    box-shadow: 0 0 2.5rem rgb(255 74 46 / 0.65);
    font: 900 5rem/1.5 var(--numbers);
    letter-spacing: 0.06em;
    animation: breathe 1.2s infinite alternate ease-in-out;
  }
  .buttons {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.6rem;
    max-width: 100%;
  }
  .games {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0.6rem 2rem;
    border: 0.3rem solid var(--loud);
    border-radius: 6rem;
    background: var(--panel-light);
    font: 900 2rem/1.5 var(--numbers);
  }
  .games :global(.emoji) {
    font-size: 3rem;
  }
  .games:active {
    background: var(--panel);
  }
  .start:active {
    background: #a80f17;
  }
  /* Only the glow moves; the button itself stays where the finger expects it. */
  @keyframes breathe {
    to {
      box-shadow: 0 0 5rem 0.8rem rgb(255 74 46 / 0.9);
    }
  }
  @keyframes gleam {
    30%,
    to {
      transform: translateX(100%);
    }
  }
  @keyframes glow {
    to {
      background: var(--color);
      color: #000;
    }
  }
  @media (max-width: 700px) and (min-height: 560px), (max-width: 600px) {
    main {
      height: auto;
      min-height: 100%;
    }
    .lists {
      grid-template-columns: 1fr;
    }
    .row {
      min-height: 3.2rem;
    }
    footer {
      position: sticky;
      bottom: 1rem;
    }
    .buttons {
      width: 100%;
      gap: 0.8rem;
    }
    .start {
      flex: 1;
      min-width: 0;
      padding-inline: 0;
      font-size: min(4.4rem, 11vw);
    }
    .games {
      flex-direction: column;
      gap: 0;
      padding: 0.4rem 1.4rem;
      border-radius: 2.4rem;
      font-size: 1.2rem;
    }
  }
  @media (min-width: 601px) and (max-height: 559px) {
    main {
      height: auto;
      min-height: 100%;
      padding-block: 0.4rem 0.6rem;
      gap: 0.4rem;
    }
    h1 {
      font-size: 2rem;
    }
    .tool {
      height: 3rem;
    }
    section {
      padding-bottom: 0.6rem;
    }
    h2 {
      margin-bottom: 0.3rem;
      font-size: 1.6rem;
    }
    ol {
      grid-template-rows: repeat(5, minmax(3rem, 1fr));
      gap: 0.3rem;
    }
    .animal {
      font-size: 2.4rem;
    }
    .name {
      font-size: 1.5rem;
      line-height: 1.1;
    }
    .value {
      font-size: 1.1rem;
      line-height: 1.1;
    }
    .listen {
      font-size: 1.1rem;
    }
    footer {
      position: sticky;
      bottom: 0.6rem;
    }
    .start {
      border-width: 0.3rem;
      font-size: 2.8rem;
      line-height: 1.25;
    }
    .games {
      padding: 0.2rem 1.6rem;
      font-size: 1.6rem;
    }
    .games :global(.emoji) {
      font-size: 2.4rem;
    }
  }
</style>
