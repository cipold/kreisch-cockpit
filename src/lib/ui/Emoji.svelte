<script lang="ts">
  import { EMOJI } from './emoji'

  let { name }: { name: string } = $props()
  const Icon = $derived(EMOJI[name] ?? EMOJI['glowing-star']!)
</script>

<span class="emoji" aria-hidden="true"><Icon /></span>

<style>
  .emoji {
    display: inline-flex;
    flex: none;
  }
  .emoji :global(svg) {
    width: 1em;
    height: 1em;
  }
</style>
