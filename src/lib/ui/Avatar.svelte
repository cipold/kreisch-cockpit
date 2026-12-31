<script lang="ts">
  import Emoji from './Emoji.svelte'

  /** The GIF of the scream, or the animal when there is none. The font size sets the size of both. */
  let { picture, icon }: { picture?: string | undefined; icon: string } = $props()
</script>

{#if picture}<img src={picture} alt="" />{:else}<Emoji name={icon} />{/if}

<style>
  img {
    flex: none;
    width: 1em;
    height: 1em;
    border-radius: 24%;
    object-fit: cover;
  }
</style>
