<script lang="ts">
  import ArrowLeft from '~icons/lucide/arrow-left'
  import Bug from '~icons/lucide/bug'
  import Download from '~icons/lucide/download'
  import Pencil from '~icons/lucide/pencil'
  import Trash from '~icons/lucide/trash'
  import Upload from '~icons/lucide/upload'
  import { clearBest } from '../arcade/records'
  import { game } from '../game/game.svelte'
  import { CATEGORY_LIST, cleanName, playerKey, type Player } from '../game/leaderboard'
  import Avatar from '../ui/Avatar.svelte'
  import Message from '../ui/Message.svelte'
  import Calibration from './Calibration.svelte'

  let open = $state<string | null>(null)
  let renaming = $state<string | null>(null)
  let newName = $state('')
  let question = $state<{ text: string; action: () => Promise<unknown> } | null>(null)

  const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })
  const screams = (count: number) => (count === 1 ? '1 Aufnahme' : `${count} Aufnahmen`)

  function confirm() {
    void question?.action()
    question = null
  }

  async function rename(event: SubmitEvent, player: Player) {
    event.preventDefault()
    if (cleanName(newName) && (await game.renamePlayer(player.key, newName))) renaming = null
  }

  async function download() {
    const blob = await game.backup()
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = Object.assign(document.createElement('a'), { href: url, download: `kreisch-cockpit-${new Date().toISOString().slice(0, 10)}.zip` })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  async function restore(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (file && (await game.restore(file))) game.message = 'Die Sicherung wurde eingelesen.'
  }
</script>

<main>
  <header>
    <button class="button" onclick={() => (game.screen = { name: 'home' })}><ArrowLeft /> Zurück</button>
    <h1>Betreuer-Menü</h1>
  </header>

  <div class="columns">
    <section>
      <h2>Namen und Aufnahmen</h2>
      {#if game.players.length === 0}<p class="muted">Noch hat niemand gekreischt.</p>{/if}
      <ul>
        {#each game.players as player (player.key)}
          <li>
            {#if renaming === player.key}
              <form onsubmit={(event) => rename(event, player)}>
                <!-- svelte-ignore a11y_autofocus -->
                <input aria-label="Neuer Name" bind:value={newName} maxlength="16" autofocus autocomplete="off" />
                <button class="button primary" disabled={!cleanName(newName)}>Umbenennen</button>
                <button type="button" class="button" onclick={() => (renaming = null)}>Abbrechen</button>
              </form>
            {:else}
              <div class="player">
                <button class="who" aria-expanded={open === player.key} onclick={() => (open = open === player.key ? null : player.key)}>
                  <Avatar picture={game.latestGifOf(player.name)} icon={player.animal.icon} />
                  {player.name} <span class="muted">{screams(player.count)}</span>
                </button>
                <button class="button icon" aria-label="{player.name} umbenennen" onclick={() => ((renaming = player.key), (newName = player.name))}>
                  <Pencil />
                </button>
                <button
                  class="button icon danger"
                  aria-label="{player.name} löschen"
                  onclick={() =>
                    (question = { text: `„${player.name}“ mit ${screams(player.count)} für immer löschen?`, action: () => game.removePlayer(player.key) })}
                >
                  <Trash />
                </button>
              </div>
            {/if}
            {#if open === player.key}
              {#each game.entriesOf(player.key) as entry (entry.id)}
                <div class="entry">
                  <span>{dateFormat.format(entry.createdAt)}</span>
                  {#each CATEGORY_LIST as category (category.key)}
                    {const value = $derived(category.value(entry.metrics))}
                    <span>{value === null ? '–' : category.format(value)} {category.unit}</span>
                  {/each}
                  {#if game.gifOf(entry)}
                    <a class="button icon" aria-label="GIF speichern" href={game.gifOf(entry)} download="kreischen-{playerKey(entry.name)}.gif"><Download /></a>
                  {/if}
                  <button
                    class="button icon danger"
                    aria-label="Aufnahme löschen"
                    onclick={() => (question = { text: `Diese Aufnahme von „${entry.name}“ für immer löschen?`, action: () => game.removeEntries([entry.id]) })}
                  >
                    <Trash />
                  </button>
                </div>
              {/each}
            {/if}
          </li>
        {/each}
      </ul>
    </section>

    <div class="side">
      <Calibration />
      <section>
        <h2>Daten</h2>
        <p class="muted">Alles liegt nur in diesem Browser. Eine Sicherung enthält die Listen, alle Aufnahmen und GIFs.</p>
        <div class="actions">
          <button class="button" disabled={game.entries.length === 0} onclick={download}><Download /> Sicherung speichern</button>
          <label class="button">
            <Upload /> Sicherung einlesen<input type="file" accept=".zip,application/zip" onchange={(event) => restore(event.currentTarget)} />
          </label>
          <button
            class="button danger"
            disabled={game.entries.length === 0}
            onclick={() =>
              (question = {
                text: `Alle Listen leeren und ${screams(game.entries.length)} für immer löschen?`,
                action: () => game.removeEntries(game.entries.map(({ id }) => id)),
              })}
          >
            <Trash /> Alles löschen
          </button>
          <button class="button danger" onclick={() => (question = { text: 'Die Rekorde aller Spiele für immer löschen?', action: async () => clearBest() })}>
            <Trash /> Spiele-Rekorde löschen
          </button>
        </div>
      </section>
      <section>
        <h2>Kamera</h2>
        <p class="muted">Macht beim Kreischen ein GIF: am Start, alle 2 Sekunden und am Ende. Es ersetzt das Tier und bleibt auf diesem Gerät.</p>
        <label class="switch">
          <input type="checkbox" checked={game.cameraWanted} onchange={(event) => game.setCameraWanted(event.currentTarget.checked)} /> GIFs aufnehmen
        </label>
      </section>
      <section>
        <h2>Technik</h2>
        <button class="button" onclick={() => (game.screen = { name: 'debug' })}><Bug /> Debug-Ansicht</button>
      </section>
    </div>
  </div>
</main>

{#if question}
  <Message text={question.text} onclose={() => (question = null)}>
    <button class="button" onclick={() => (question = null)}>Abbrechen</button>
    <button class="button danger" onclick={confirm}>Löschen</button>
  </Message>
{/if}

<style>
  main {
    padding: 1.2rem 1.5rem;
  }
  header {
    display: flex;
    align-items: center;
    gap: 2rem;
    margin-bottom: 1.2rem;
  }
  h1 {
    font-size: 2.6rem;
  }
  main :global(h2) {
    font-size: 1.9rem;
    margin-bottom: 0.6rem;
  }
  main :global(section) {
    padding: 1.2rem 1.5rem;
    border-radius: 1.6rem;
    background: var(--panel);
    font-size: 1.4rem;
  }
  main :global(.muted) {
    color: var(--muted);
    font-size: 1.3rem;
  }
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 34rem), 1fr));
    align-items: start;
    gap: 1.2rem;
  }
  .side {
    display: grid;
    gap: 1.2rem;
  }
  ul {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .player,
  form,
  .entry,
  .actions {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .actions {
    flex-wrap: wrap;
    margin-top: 0.8rem;
  }
  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.8rem;
    min-height: 3.6rem;
    font-size: 1.7rem;
    text-align: left;
  }
  .icon {
    padding: 0 1.1rem;
  }
  .entry {
    justify-content: space-between;
    padding: 0.4rem 0 0.4rem 2.5rem;
    font-size: 1.3rem;
  }
  form input {
    flex: 1;
    min-width: 0;
    height: 3.6rem;
    padding: 0 1rem;
    border: none;
    border-radius: 1rem;
    background: #fff;
    color: #0b1233;
    user-select: text;
    -webkit-user-select: text;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    font-size: 1.5rem;
    font-weight: 800;
  }
  .switch input {
    width: 2rem;
    height: 2rem;
    accent-color: var(--long);
  }
  label.button input {
    position: absolute;
    width: 1px;
    opacity: 0;
  }
</style>
