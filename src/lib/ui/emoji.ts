import type { Component } from 'svelte'
import chicken from '~icons/fluent-emoji/chicken'
import cowFace from '~icons/fluent-emoji/cow-face'
import cricket from '~icons/fluent-emoji/cricket'
import dogFace from '~icons/fluent-emoji/dog-face'
import dolphin from '~icons/fluent-emoji/dolphin'
import duck from '~icons/fluent-emoji/duck'
import elephant from '~icons/fluent-emoji/elephant'
import frog from '~icons/fluent-emoji/frog'
import frontFacingBabyChick from '~icons/fluent-emoji/front-facing-baby-chick'
import glowingStar from '~icons/fluent-emoji/glowing-star'
import goose from '~icons/fluent-emoji/goose'
import leopard from '~icons/fluent-emoji/leopard'
import lion from '~icons/fluent-emoji/lion'
import loudspeaker from '~icons/fluent-emoji/loudspeaker'
import monkeyFace from '~icons/fluent-emoji/monkey-face'
import mouseFace from '~icons/fluent-emoji/mouse-face'
import musicalNotes from '~icons/fluent-emoji/musical-notes'
import owl from '~icons/fluent-emoji/owl'
import parrot from '~icons/fluent-emoji/parrot'
import rooster from '~icons/fluent-emoji/rooster'
import spoutingWhale from '~icons/fluent-emoji/spouting-whale'
import stopwatch from '~icons/fluent-emoji/stopwatch'
import tigerFace from '~icons/fluent-emoji/tiger-face'
import trophy from '~icons/fluent-emoji/trophy'
import unicorn from '~icons/fluent-emoji/unicorn'
import videoGame from '~icons/fluent-emoji/video-game'
import wolf from '~icons/fluent-emoji/wolf'

/** Fluent Emoji by Microsoft (MIT): they look the same on every device, unlike the emoji of the system. */
export const EMOJI: Record<string, Component> = {
  chicken,
  'cow-face': cowFace,
  cricket,
  'dog-face': dogFace,
  dolphin,
  duck,
  elephant,
  frog,
  'front-facing-baby-chick': frontFacingBabyChick,
  'glowing-star': glowingStar,
  goose,
  leopard,
  lion,
  loudspeaker,
  'monkey-face': monkeyFace,
  'mouse-face': mouseFace,
  'musical-notes': musicalNotes,
  owl,
  parrot,
  rooster,
  'spouting-whale': spoutingWhale,
  stopwatch,
  'tiger-face': tigerFace,
  trophy,
  unicorn,
  'video-game': videoGame,
  wolf,
}
