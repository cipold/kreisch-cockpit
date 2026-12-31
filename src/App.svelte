<script lang="ts">
  import { onMount } from 'svelte'
  import { game } from './lib/game/game.svelte'
  import Admin from './lib/screens/Admin.svelte'
  import Countdown from './lib/screens/Countdown.svelte'
  import Debug from './lib/screens/Debug.svelte'
  import Home from './lib/screens/Home.svelte'
  import Play from './lib/screens/Play.svelte'
  import Replay from './lib/screens/Replay.svelte'
  import Result from './lib/screens/Result.svelte'
  import Message from './lib/ui/Message.svelte'

  const screen = $derived(game.screen)
  const screenName = $derived(screen.name)

  // On a phone some screens scroll; the next one starts at the top.
  $effect(() => {
    if (screenName) window.scrollTo(0, 0)
  })

  async function keepScreenOn() {
    // Not every browser has it, and it fails on a low battery; the game works without it.
    if (document.visibilityState === 'visible') await navigator.wakeLock?.request('screen').catch(() => {})
  }

  // Loaded beside the start page: the contest does not wait for the games, and they are there when somebody taps.
  const arcade = import('./lib/arcade/Arcade.svelte')

  onMount(() => {
    void game.load()
    void keepScreenOn()
  })
</script>

<svelte:document onvisibilitychange={keepScreenOn} />

{#if screen.name === 'home'}
  <Home highlight={screen.highlight} />
{:else if screen.name === 'preparing'}
  <Countdown count={null} />
{:else if screen.name === 'countdown'}
  <Countdown count={screen.count} view={game.cameraView} />
{:else if screen.name === 'listening' || screen.name === 'stopped'}
  <Play session={screen.session} stopped={screen.name === 'stopped'} />
{:else if screen.name === 'result'}
  <Result scream={screen.scream} gif={screen.gif} />
{:else if screen.name === 'replay'}
  <Replay
    scream={screen.scream}
    name={screen.entry.name}
    picture={game.gifOf(screen.entry) ?? game.latestGifOf(screen.entry.name)}
    icon={game.playerOf(screen.entry.name)?.animal.icon}
    onclose={() => (game.screen = { name: 'home' })}
  />
{:else if screen.name === 'arcade'}
  {#await arcade then { default: Arcade }}<Arcade />{/await}
{:else if screen.name === 'admin'}
  <Admin />
{:else}
  <Debug />
{/if}

{#if game.message}
  <Message text={game.message} onclose={() => (game.message = null)} />
{/if}
