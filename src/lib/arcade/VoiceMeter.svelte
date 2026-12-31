<script lang="ts">
  import { animate } from '../ui/canvas'
  import type { VoiceInput } from './voice'

  /** `pitched`: the game listens to the pitch, so it is shown as well. */
  let { voice, pitched }: { voice: VoiceInput; pitched: boolean } = $props()

  let level = $state(0)
  let pitch = $state(0.5)
  let screaming = $state(false)
  $effect(() =>
    animate(() => {
      level = voice.level
      pitch = voice.pitch
      screaming = voice.screaming
    }),
  )
</script>

<!-- What the microphone hears, the same in every game: how loud, and how high. -->
<div class="meter" aria-hidden="true">
  <span>LAUT</span>
  <div class="bar"><div class="fill" style:transform="scaleX({level})"></div></div>
  {#if pitched}
    <span class="high">HOCH</span>
    <div class="bar pitch"><div class={['dot', { screaming }]} style:left="{pitch * 100}%"></div></div>
  {/if}
</div>

<style>
  .meter {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    font: 900 1.2rem var(--numbers);
    color: var(--loud);
  }
  .high {
    margin-left: 0.8rem;
    color: var(--high);
  }
  .bar {
    position: relative;
    flex: 1;
    height: 1.2rem;
    border-radius: 1rem;
    background: rgb(150 170 255 / 0.22);
  }
  .bar:not(.pitch) {
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: linear-gradient(90deg, var(--loud), var(--gold) 70%, var(--hot));
    transform-origin: left;
  }
  .pitch {
    background: linear-gradient(90deg, rgb(255 79 176 / 0.2), rgb(255 79 176 / 0.65));
  }
  .dot {
    position: absolute;
    top: 50%;
    width: 1.8rem;
    height: 1.8rem;
    margin: -0.9rem;
    border-radius: 50%;
    background: var(--muted);
    opacity: 0.6;
  }
  .dot.screaming {
    background: #fff;
    box-shadow: 0 0 1.2rem var(--high);
    opacity: 1;
  }
</style>
