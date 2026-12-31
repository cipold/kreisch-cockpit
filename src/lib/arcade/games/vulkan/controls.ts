/** Small pictures of the volcano for the explanation; they look as it does in the game. */
const volcano = (parts: string) =>
  `<svg width="1em" height="1em" viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M40 28Q34 62 6 92H94Q66 62 60 28Q50 33 40 28Z" fill="#7b4590" stroke="#c79bee" stroke-width="3"/>
<path d="M46 32H54V66H46Z" fill="#1b0d2c"/>${parts}</svg>`
const mouth = (rim: string, lava = '') =>
  `<ellipse cx="50" cy="74" rx="23" ry="12" fill="#1b0d2c"/>${lava}<ellipse cx="50" cy="74" rx="23" ry="12" stroke="${rim}" stroke-width="5"/>`
const LAVA = '<path d="M28 75Q39 70 50 75T72 75Q68 86 50 86T28 75Z" fill="#ffb21a"/>'
const squeezed = '<path d="M32 46L39 51L32 56M68 46L61 51L68 56" stroke="#fff" stroke-width="4"/>'

export const breathesIn = volcano(
  `<path d="M50 4V20M27 8L37 21M73 8L63 21" stroke="#19e3ff" stroke-width="5"/>
<path d="M31 50Q36 56 41 50M59 50Q64 56 69 50" stroke="#fff" stroke-width="4"/>${mouth('#19e3ff')}`,
)
export const screams = volcano(`${squeezed}${mouth('#b4ff3d', LAVA)}`)
export const reachesRing = volcano(
  `${mouth('#6b4aa8', LAVA)}<path d="M50 72V38" stroke="#ff5a1f" stroke-width="8"/><path d="M50 72V39" stroke="#ffd60a" stroke-width="3"/>
${squeezed}<ellipse cx="50" cy="37" rx="14" ry="5" stroke="#b4ff3d" stroke-width="5"/>
<path d="M50 20V8M36 20L29 10M64 20L71 10" stroke="#ff5a1f" stroke-width="5"/>`,
)
