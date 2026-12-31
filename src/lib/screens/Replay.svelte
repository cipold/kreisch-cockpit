<script lang="ts">
  import { onMount } from 'svelte'
  import ArrowLeft from '~icons/lucide/arrow-left'
  import Pause from '~icons/lucide/pause'
  import PlayIcon from '~icons/lucide/play'
  import { trackOf } from '../analysis/replay'
  import type { RecordedScream } from '../analysis/session'
  import { Player } from '../audio/player'
  import { game } from '../game/game.svelte'
  import { CATEGORIES } from '../game/leaderboard'
  import { animate } from '../ui/canvas'
  import Dashboard, { type DashboardState } from '../ui/Dashboard.svelte'
  import Avatar from '../ui/Avatar.svelte'

  let { scream, name, picture, icon, onclose }: { scream: RecordedScream; name: string; picture?: string | undefined; icon?: string; onclose: () => void } =
    $props()

  // A replay always shows one recording; another one creates a new component.
  // svelte-ignore state_referenced_locally
  const track = trackOf(scream)
  // svelte-ignore state_referenced_locally
  const player = new Player(scream.samples, scream.sampleRate)
  // svelte-ignore state_referenced_locally
  const startS = scream.startFrame * track.frameS

  let positionS = $state(0)
  let playing = $state(false)
  const shown = $derived(Math.max(0, Math.min(track.frames.length, Math.floor((positionS - startS) / track.frameS))))
  const finished = $derived(shown === track.frames.length)

  $effect(() =>
    animate(() => {
      positionS = player.positionS
      playing = player.playing
    }),
  )
  onMount(() => {
    void player.play()
    return () => player.pause()
  })

  const read = (): DashboardState => ({
    live: track.frames[shown - 1] ?? null,
    frames: track.frames.slice(0, shown),
    frameS: track.frameS,
    metrics: track.metrics[shown - 1] ?? { durationS: 0, maxDb: null, maxHz: null },
    glass: track.glass[shown - 1] ?? 0,
    spanS: Math.max(3, Math.ceil(scream.metrics.durationS * 1.1)),
  })
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onclose()} />

<Dashboard {read} {finished} records={game.records} broken={finished && track.glass.at(-1)! >= 1}>
  {#snippet header()}
    <button class="button back" onclick={onclose}><ArrowLeft /> Zurück</button>
    <span class="who">
      {#if icon}<Avatar {picture} {icon} />{/if}
      {name}
    </span>
  {/snippet}
  {#snippet footer()}
    <button class="button primary play" aria-label={playing ? 'Pause' : 'Abspielen'} onclick={() => (playing ? player.pause() : player.play())}>
      {#if playing}<Pause />{:else}<PlayIcon />{/if}
    </button>
    <input
      type="range"
      aria-label="Stelle in der Aufnahme"
      min="0"
      max={player.durationS}
      step="0.01"
      value={positionS}
      oninput={(event) => player.seek(event.currentTarget.valueAsNumber)}
    />
    <span class="time">{CATEGORIES.long.format(positionS)} / {CATEGORIES.long.format(player.durationS)} s</span>
  {/snippet}
</Dashboard>

<style>
  .back {
    position: absolute;
    left: 1.5rem;
    top: 1.3rem;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 1rem;
    font-size: 3.4rem;
    font-weight: 800;
  }
  .play {
    font-size: 2.2rem;
    min-height: 4.4rem;
    min-width: 7rem;
  }
  input {
    flex: 1;
    min-width: 0;
    height: 3rem;
    accent-color: var(--long);
    touch-action: none;
  }
  .time {
    min-width: 9.5rem;
    text-align: right;
    white-space: nowrap;
    font: 700 1.3rem var(--numbers);
  }
  @media (max-width: 700px) and (min-height: 560px) {
    .back {
      position: static;
      align-self: flex-start;
    }
    .who {
      font-size: min(3.4rem, 8vw);
      white-space: nowrap;
    }
    .play {
      min-width: 5rem;
    }
  }
  @media (max-height: 559px) {
    .back {
      top: 0.5rem;
    }
    .who {
      font-size: 2.4rem;
    }
    .play {
      min-height: 3.6rem;
    }
  }
  @media (max-height: 559px) and (max-width: 640px) {
    .back {
      position: static;
    }
    .who {
      margin-inline: auto;
      font-size: min(2.4rem, 4.5vw);
      white-space: nowrap;
    }
    .play {
      min-width: 5rem;
    }
  }
</style>
