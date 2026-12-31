export interface Wave {
  screamS: number
  /** Loudness (as in VoiceInput) that reaches the ring. It grows no faster than `loudness` gets used to a quiet microphone. */
  target: number
  /** Place of the ring in the vent: 0 is the chamber, 1 the crater. */
  ring: number
}

export const WAVES: readonly Wave[] = [
  { screamS: 1.6, target: 0.5, ring: 0.4 },
  { screamS: 2, target: 0.6, ring: 0.52 },
  { screamS: 2.2, target: 0.68, ring: 0.64 },
  { screamS: 2.4, target: 0.75, ring: 0.76 },
  { screamS: 2.6, target: 0.82, ring: 0.88 },
  { screamS: 3, target: 0.9, ring: 1 },
]

/** The last tick has to be over well before the start, because the voice is deaf meanwhile:
 * who screams all the time must be heard before the start. */
export const BEAT_S = 1
export const COUNTDOWN_S = 3 * BEAT_S

/** From this pressure on the second and third act begin: smoke, then boiling lava. */
export const ACTS = [0.3, 0.62] as const

/** What the lava can reach in the sky, as a share of the greatest height. */
export const LANDMARKS = [
  { height: 0.12, name: 'bird', text: 'Eure Lava ist so hoch geflogen wie ein Vogel!' },
  { height: 0.3, name: 'cloud', text: 'Eure Lava ist bis in die Wolken geflogen!' },
  { height: 0.5, name: 'airplane', text: 'Eure Lava ist so hoch geflogen wie ein Flugzeug!' },
  { height: 0.68, name: 'satellite', text: 'Eure Lava ist bis ins Weltall geflogen!' },
  { height: 0.86, name: 'moon', text: 'Wahnsinn! Eure Lava ist bis zum Mond geflogen!' },
] as const

/** Above the crater and the ring in every window. */
export const BANNER_AT = 0.25
