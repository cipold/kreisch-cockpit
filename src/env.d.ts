declare module '*?url&no-inline' {
  const url: string
  export default url
}
declare module '~icons/*' {
  import type { Component } from 'svelte'
  import type { SvelteHTMLElements } from 'svelte/elements'
  const component: Component<SvelteHTMLElements['svg']>
  export default component
}
