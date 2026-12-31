<script lang="ts">
  import type { Snippet } from 'svelte'

  let { text, onclose, children }: { text: string; onclose: () => void; children?: Snippet } = $props()
  let dialog: HTMLDialogElement

  $effect(() => dialog.showModal())
</script>

<dialog bind:this={dialog} {onclose}>
  <p>{text}</p>
  <div class="buttons">
    {#if children}
      {@render children()}
    {:else}
      <button class="button primary" onclick={() => dialog.close()}>Okay</button>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    max-width: min(44rem, 90vw);
    padding: 2.4rem;
    border: 0.3rem solid var(--gold);
    border-radius: 2rem;
    background: var(--panel);
    color: var(--ink);
    text-align: center;
  }
  dialog::backdrop {
    background: rgb(3 5 18 / 0.75);
  }
  p {
    font-size: 1.9rem;
    text-wrap: balance;
  }
  .buttons {
    display: flex;
    justify-content: center;
    gap: 1rem;
    margin-top: 1.8rem;
  }
</style>
