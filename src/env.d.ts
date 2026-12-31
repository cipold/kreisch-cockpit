declare module '*?url&no-inline' {
  const url: string
  export default url
}
declare module 'gifenc' {
  type Palette = [red: number, green: number, blue: number][]
  export function quantize(rgba: Uint8ClampedArray, maxColors: number): Palette
  export function applyPalette(rgba: Uint8ClampedArray, palette: Palette): Uint8Array
  export function GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, options: { palette: Palette; delay: number }): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }
}
declare module '~icons/fluent-emoji/*?raw' {
  const svg: string
  export default svg
}
declare module '~icons/*' {
  import type { Component } from 'svelte'
  import type { SvelteHTMLElements } from 'svelte/elements'
  const component: Component<SvelteHTMLElements['svg']>
  export default component
}
