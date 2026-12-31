<script lang="ts">
  import type { ScreamSession } from '../analysis/session'
  import { game } from '../game/game.svelte'
  import { animate } from '../ui/canvas'
  import Dashboard, { type DashboardState } from '../ui/Dashboard.svelte'

  let { session, stopped }: { session: ScreamSession; stopped: boolean } = $props()

  let screaming = $state(false)
  $effect(() => animate(() => (screaming = session.status === 'screaming')))

  const read = (): DashboardState => ({
    live: stopped ? (session.track.frames.at(-1) ?? null) : session.live,
    frames: session.track.frames,
    frameS: session.track.frameS,
    metrics: session.track.latest,
    glass: session.track.glass.at(-1) ?? 0,
  })
  const broken = $derived(stopped && (session.track.glass.at(-1) ?? 0) >= 1)
</script>

<Dashboard {read} {broken} records={game.records} finished={stopped}>
  {#snippet header()}
    {#if stopped}
      <span class="state">Geschafft!</span>
    {:else}
      <span class={['state', 'go', { screaming }]}>{screaming ? 'Weiter, weiter, weiter!' : 'LOS! Kreisch!'}</span>
      <button class="button cancel" onclick={() => game.abort()}>Abbrechen</button>
    {/if}
  {/snippet}
</Dashboard>
{#if stopped}
  <div class="stop" role="status"><span>STOPP!</span></div>
{/if}

<style>
  .state {
    font-size: 3.4rem;
    font-weight: 800;
  }
  .go {
    color: #10200a;
    background: var(--long);
    border-radius: 5rem;
    padding: 0 3rem;
    animation: pulse 0.6s infinite alternate;
  }
  .go.screaming {
    background: var(--gold);
  }
  .cancel {
    position: absolute;
    right: 1.5rem;
    top: 1.3rem;
    color: var(--muted);
  }
  .stop {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(150 10 20 / 0.45);
    animation: fade 0.15s;
  }
  .stop span {
    padding: 0 5rem;
    border: 1rem solid #fff;
    border-radius: 3rem;
    background: #e3161f;
    font-size: 15rem;
    font-weight: 800;
    line-height: 1.3;
    transform: rotate(-5deg);
    animation: stamp 0.35s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  @keyframes pulse {
    to {
      transform: scale(1.06);
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @keyframes stamp {
    from {
      transform: rotate(-5deg) scale(2.2);
      opacity: 0;
    }
  }
  @media (max-width: 700px) and (min-height: 560px) {
    .state {
      font-size: min(3.4rem, 6.5vw);
      white-space: nowrap;
      margin-top: auto;
    }
    .cancel {
      position: static;
      order: -1;
      align-self: flex-end;
    }
    .stop span {
      padding: 0 2rem;
      border-width: 0.6rem;
      font-size: 20vw;
    }
  }
  @media (min-width: 701px) and (max-width: 800px) and (min-height: 560px) {
    .state {
      padding-inline: 2rem;
      font-size: 4.5vw;
    }
    .stop span {
      font-size: min(15rem, 24vw);
    }
  }
  @media (max-height: 559px) {
    .state {
      font-size: min(2.4rem, 3.4vw);
    }
    .cancel {
      top: 0.5rem;
    }
    .stop span {
      padding: 0 2rem;
      border-width: 0.6rem;
      font-size: min(20vw, 36vh);
    }
  }
  @media (max-height: 559px) and (max-width: 640px) {
    .state {
      margin-inline: auto;
      padding-inline: 1.5rem;
      white-space: nowrap;
    }
    .cancel {
      position: static;
    }
  }
</style>
