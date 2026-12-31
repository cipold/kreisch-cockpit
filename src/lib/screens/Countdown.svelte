<script lang="ts">
  import ArrowLeft from '~icons/lucide/arrow-left'

  let { count, view = null, oncancel }: { count: number | null; view?: MediaStream | null; oncancel?: () => void } = $props()
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && oncancel?.()} />

<main>
  {#if oncancel}<button class="button cancel" onclick={oncancel}><ArrowLeft /> Zurück</button>{/if}
  <div class="lights" aria-hidden="true">
    {#each [3, 2, 1] as light (light)}
      <span class={{ on: count !== null && count <= light }}></span>
    {/each}
  </div>
  {#if count === null}
    <p class="hint">Mikrofon startet …</p>
    <p class="small">Falls der Browser fragt: bitte erlauben.</p>
  {:else}
    {#key count}<div class="count" role="timer">{count}</div>{/key}
    <p class="hint">Hol tief Luft!</p>
  {/if}
  {#if view}
    <!-- Like a mirror, so that the child finds the right place in front of the camera. -->
    <video {@attach (video) => void (video.srcObject = view)} autoplay muted playsinline aria-label="Bild der Kamera"></video>
  {/if}
</main>

<style>
  .cancel {
    position: absolute;
    left: 1.5rem;
    top: 1.2rem;
  }
  /* In the corner, where it moves nothing. */
  video {
    position: absolute;
    right: 1.5rem;
    bottom: 1.5rem;
    width: min(18rem, 24vh, 34vw);
    aspect-ratio: 1;
    border: 0.35rem solid var(--gold);
    border-radius: 24%;
    object-fit: cover;
    transform: scaleX(-1);
  }
  main {
    height: 100%;
    /* The digits fly in larger than the screen. */
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    text-align: center;
  }
  .lights {
    display: flex;
    gap: 2rem;
    padding: 1.2rem 2rem;
    border-radius: 5rem;
    background: #02040f;
  }
  .lights span {
    width: 6rem;
    height: 6rem;
    border-radius: 50%;
    background: #2a1220;
  }
  .lights .on {
    background: radial-gradient(circle at 40% 35%, #ff9b7a, var(--hot) 55%);
    box-shadow: 0 0 3rem var(--hot);
  }
  .count {
    font: 900 24rem/1 var(--numbers);
    color: var(--gold);
    animation: slam 0.9s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  .hint {
    font-size: 4rem;
    font-weight: 800;
  }
  .small {
    font-size: 1.8rem;
    color: var(--muted);
  }
  @keyframes slam {
    from {
      transform: scale(2);
      opacity: 0;
    }
    40% {
      transform: scale(1);
      opacity: 1;
    }
  }
  @media (max-height: 559px) {
    .lights {
      padding: 0.6rem 1.2rem;
    }
    .lights span {
      width: 3rem;
      height: 3rem;
    }
    .count {
      font-size: 14rem;
    }
    .hint {
      font-size: 2.8rem;
    }
  }
</style>
