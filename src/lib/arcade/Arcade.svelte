<script lang="ts">
  import { onMount } from 'svelte'
  import Countdown from '../screens/Countdown.svelte'
  import GameIntro from './GameIntro.svelte'
  import GameMenu from './GameMenu.svelte'
  import GameOver from './GameOver.svelte'
  import GamePlay from './GamePlay.svelte'
  import { ArcadeSession } from './session.svelte'

  const session = new ArcadeSession()
  const phase = $derived(session.phase)

  /** Keyboard and screen reader go on at the heading of the new screen. */
  $effect(() => {
    if (phase.name === 'menu' || phase.name === 'intro' || phase.name === 'result') document.querySelector<HTMLElement>('main h1')?.focus()
  })

  onMount(() => {
    void session.open()
    return () => session.close()
  })
</script>

{#if phase.name === 'opening'}
  <Countdown count={null} oncancel={() => session.leave()} />
{:else if phase.name === 'menu'}
  <GameMenu {session} />
{:else if phase.name === 'intro'}
  <GameIntro {session} definition={phase.definition} />
{:else if phase.name === 'countdown'}
  <Countdown count={phase.count} oncancel={session.menu} />
{:else if phase.name === 'playing'}
  <GamePlay {session} definition={phase.definition} />
{:else}
  <GameOver {session} definition={phase.definition} result={phase.result} record={phase.record} />
{/if}

<style>
  /* An upright tablet has room for larger letters than the rest of the app uses there. */
  @media (min-width: 701px) and (max-width: 1100px) and (orientation: portrait) {
    :global(:root:has(main.arcade)) {
      font-size: clamp(12px, min(2vw, 1.4vh), 24px);
    }
  }
  :global(main.arcade h1) {
    outline: none;
  }
</style>
