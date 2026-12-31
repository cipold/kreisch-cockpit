<script lang="ts">
  import confetti from 'canvas-confetti'
  import { onMount } from 'svelte'
  import Download from '~icons/lucide/download'
  import PlayIcon from '~icons/lucide/play'
  import type { RecordedScream } from '../analysis/session'
  import { playFanfare } from '../audio/sounds'
  import { animalOf, profileOf } from '../game/animal'
  import { compare } from '../game/compare'
  import { game } from '../game/game.svelte'
  import { CATEGORY_LIST, cleanName, isRecord, playerKey } from '../game/leaderboard'
  import Avatar from '../ui/Avatar.svelte'
  import Emoji from '../ui/Emoji.svelte'
  import Message from '../ui/Message.svelte'
  import Replay from './Replay.svelte'

  let { scream, gif }: { scream: RecordedScream; gif: ArrayBuffer | null } = $props()

  // A result always shows one scream; another one creates a new component.
  // svelte-ignore state_referenced_locally
  const picture = gif ? URL.createObjectURL(new Blob([gif], { type: 'image/gif' })) : undefined
  onMount(() => () => picture && URL.revokeObjectURL(picture))

  const cards = $derived(
    CATEGORY_LIST.map((category) => {
      const value = category.value(scream.metrics)
      return { category, value, record: isRecord(scream.metrics, game.records, category), comparison: value === null ? null : compare(category.key, value) }
    }),
  )
  const hasRecord = $derived(cards.some(({ record }) => record))

  let name = $state('')
  let saving = $state(false)
  let listening = $state(false)
  let discarding = $state(false)

  const key = $derived(playerKey(name))
  const known = $derived(game.players.find((player) => player.key === key))
  // A child who has screamed before brings the best values along.
  const animal = $derived(animalOf(profileOf([scream.metrics, ...(known ? game.entriesOf(known.key).map(({ metrics }) => metrics) : [])])))
  // Without a text all earlier names are offered, the latest first; typing narrows them down.
  const suggestions = $derived(game.players.filter((player) => player.key !== key && player.key.startsWith(key)))

  async function save(event: SubmitEvent) {
    event.preventDefault()
    if (!cleanName(name) || saving) return
    saving = true
    await game.saveScream(scream, name, gif)
    saving = false
  }

  onMount(() => {
    if (!hasRecord) return
    void playFanfare()
    const colors = ['#19e3ff', '#ff4fb0', '#b4ff3d', '#ffd60a', '#ff4a2e']
    for (const [x, angle] of [
      [0, 60],
      [1, 120],
    ] as const)
      void confetti({ particleCount: 150, spread: 75, startVelocity: 65, angle, origin: { x, y: 0.8 }, colors, scalar: 1.4, disableForReducedMotion: true })
  })
</script>

{#if listening}
  <Replay {scream} name={cleanName(name) || 'Dein Kreischen'} onclose={() => (listening = false)} />
{:else}
  <main>
    <div class="cards">
      {#each cards as { category, value, record, comparison } (category.key)}
        <section class={[category.key, { record }]}>
          <h2>{category.short}</h2>
          {#if value !== null && comparison}
            <span class="animal"><Emoji name={comparison.icon} /></span>
            <p class="value">{category.format(value)} <small>{category.unit}</small></p>
            <p class="text">{comparison.text}</p>
          {:else}
            <p class="value">–</p>
            <p class="text">Kein klarer Ton</p>
          {/if}
          {#if record}<p class="badge"><Emoji name="trophy" /> Neuer Rekord!</p>{/if}
        </section>
      {/each}
    </div>

    <div class="profile">
      {#key animal.icon}<span class="big"><Avatar {picture} icon={animal.icon} /></span>{/key}
      <p>Du kreischst wie <strong>{animal.name}</strong>!</p>
    </div>

    <form onsubmit={save}>
      <label for="name">Wie heißt du?</label>
      <div class="line">
        <input
          id="name"
          bind:value={name}
          maxlength="16"
          placeholder="Dein Name"
          autocomplete="off"
          autocapitalize="words"
          spellcheck="false"
          enterkeyhint="done"
        />
        <button class="button primary save" disabled={!cleanName(name) || saving}>Speichern</button>
      </div>
      {#if known}
        <p class="hint">Hallo {known.name}! Du bist ein anderes Kind? Dann schreib noch einen Buchstaben dazu, z. B. „{known.name} B“.</p>
      {:else if suggestions.length > 0}
        <div class="names" role="group" aria-label="Frühere Namen">
          {#each suggestions as player (player.key)}
            <button type="button" class="chip" onclick={() => (name = player.name)}>
              <Avatar picture={game.latestGifOf(player.name)} icon={player.animal.icon} />
              {player.name}
            </button>
          {/each}
        </div>
      {/if}
    </form>

    <footer>
      <button class="button" onclick={() => (listening = true)}><PlayIcon /> Anhören</button>
      {#if picture}<a class="button" href={picture} download="kreischen.gif"><Download /> GIF</a>{/if}
      <button class="button quiet" onclick={() => (discarding = true)}>Nicht speichern</button>
    </footer>
  </main>
{/if}

{#if discarding}
  <Message text="Dieses Kreischen wirklich wegwerfen?" onclose={() => (discarding = false)}>
    <button class="button primary" onclick={() => (discarding = false)}>Behalten</button>
    <button class="button danger" onclick={() => (game.screen = { name: 'home' })}>Wegwerfen</button>
  </Message>
{/if}

<style>
  main {
    min-height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 1.2rem 1.5rem;
    gap: 1rem;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1.2rem;
  }
  section {
    --color: var(--loud);
    position: relative;
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    column-gap: 1rem;
    padding: 0.8rem 1.4rem 1rem;
    border: 0.35rem solid var(--color);
    border-radius: 1.8rem;
    background: var(--panel);
  }
  section > * {
    grid-column: 2;
  }
  .high {
    --color: var(--high);
  }
  .long {
    --color: var(--long);
  }
  .record {
    border-color: var(--gold);
    box-shadow: 0 0 2rem rgb(255 214 10 / 0.5);
  }
  h2 {
    font-size: 1.6rem;
    font-weight: 800;
    color: var(--color);
  }
  .animal {
    grid-column: 1;
    grid-row: 1 / 4;
    font-size: 8rem;
    display: flex;
  }
  .value {
    font: 900 3.3rem/1.15 var(--numbers);
    white-space: nowrap;
  }
  small {
    font:
      800 1.8rem 'Baloo 2',
      sans-serif;
  }
  .text {
    font-size: 1.6rem;
    line-height: 1.15;
  }
  .badge {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 0.6rem;
    border-radius: 1rem;
    background: var(--gold);
    color: #241c00;
    font-size: 1.8rem;
    font-weight: 800;
  }
  form {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.8rem;
  }
  label {
    font-size: 2.6rem;
    font-weight: 800;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  .profile {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.6rem;
    font-size: 3.2rem;
    font-weight: 800;
  }
  .profile strong {
    color: var(--gold);
  }
  .big {
    display: flex;
    font-size: 11rem;
    animation: pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  @keyframes pop {
    from {
      transform: scale(0.2) rotate(-25deg);
    }
  }
  input {
    width: 26rem;
    height: 5rem;
    padding: 0 1.4rem;
    border: 0.3rem solid var(--muted);
    border-radius: 1.4rem;
    background: #fff;
    color: #0b1233;
    font-size: 2.6rem;
    font-weight: 800;
    user-select: text;
    -webkit-user-select: text;
  }
  .save {
    height: 5rem;
    font-size: 2.1rem;
  }
  .names {
    display: flex;
    gap: 0.7rem;
    max-width: 100%;
    padding: 0.3rem;
    overflow-x: auto;
  }
  .chip {
    flex: none;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 3.6rem;
    padding: 0 1.3rem;
    border-radius: 2rem;
    background: var(--panel-light);
    font-size: 1.7rem;
    font-weight: 800;
  }
  .hint {
    min-height: 4.2rem;
    display: grid;
    place-items: center;
    font-size: 1.5rem;
    color: var(--gold);
    text-align: center;
  }
  footer {
    flex-wrap: wrap;
    gap: 0.6rem;
    display: flex;
    justify-content: space-between;
  }
  .quiet {
    background: none;
    color: var(--muted);
  }
  @media (max-width: 700px) and (min-height: 560px), (max-width: 600px) {
    .cards {
      grid-template-columns: 1fr;
      gap: 0.8rem;
    }
    section {
      padding-block: 0.4rem 0.6rem;
    }
    .animal {
      font-size: 6rem;
    }
    .profile {
      font-size: 2.4rem;
    }
    .big {
      font-size: 7rem;
    }
    form,
    .line {
      align-items: stretch;
    }
    label {
      text-align: center;
    }
    .line {
      flex-direction: column;
    }
    input {
      width: 100%;
    }
  }
  /* Too narrow for an animal beside the text, but wide enough for three cards. */
  @media (min-width: 701px) and (max-width: 959px) and (min-height: 560px) {
    .cards {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    section {
      grid-template-columns: minmax(0, 1fr);
      justify-items: center;
      align-content: start;
      text-align: center;
    }
    section > *,
    .animal {
      grid-area: auto;
    }
    .badge {
      justify-self: stretch;
    }
  }
  @media (min-width: 601px) and (max-height: 559px) {
    main {
      padding-block: 0.6rem;
      gap: 0.6rem;
    }
    .cards {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.7rem;
    }
    section {
      column-gap: 0.6rem;
      padding: 0.3rem 0.7rem 0.5rem;
      border-width: 0.25rem;
    }
    h2,
    .text,
    .badge,
    small {
      font-size: 1.2rem;
    }
    .badge {
      margin-top: 0.3rem;
    }
    .animal {
      font-size: 4rem;
    }
    .value {
      font-size: 2rem;
    }
    .profile {
      font-size: 2rem;
    }
    .big {
      font-size: 4.5rem;
    }
    form {
      gap: 0.4rem;
    }
    label {
      font-size: 1.8rem;
    }
    input,
    .save {
      height: 4rem;
    }
  }
</style>
