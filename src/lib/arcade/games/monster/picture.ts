import biscuit from '~icons/fluent-emoji/cookie?raw'
import cloud from '~icons/fluent-emoji/cloud?raw'
import devil from '~icons/fluent-emoji/angry-face-with-horns?raw'
import dog from '~icons/fluent-emoji/dog-face?raw'
import dragon from '~icons/fluent-emoji/dragon-face?raw'
import chick from '~icons/fluent-emoji/front-facing-baby-chick?raw'
import goblin from '~icons/fluent-emoji/goblin?raw'
import grump from '~icons/fluent-emoji/pouting-face?raw'
import hamster from '~icons/fluent-emoji/hamster?raw'
import hedgehog from '~icons/fluent-emoji/hedgehog?raw'
import koala from '~icons/fluent-emoji/koala?raw'
import loudspeaker from '~icons/fluent-emoji/loudspeaker?raw'
import ogre from '~icons/fluent-emoji/ogre?raw'
import panda from '~icons/fluent-emoji/panda?raw'
import rabbit from '~icons/fluent-emoji/rabbit-face?raw'
import heart from '~icons/fluent-emoji/red-heart?raw'
import shush from '~icons/fluent-emoji/shushing-face?raw'
import skull from '~icons/fluent-emoji/skull?raw'
import tongue from '~icons/fluent-emoji/squinting-face-with-tongue?raw'
import flower from '~icons/fluent-emoji/sunflower?raw'
import drops from '~icons/fluent-emoji/sweat-droplets?raw'
import trophy from '~icons/fluent-emoji/trophy?raw'
import troll from '~icons/fluent-emoji/troll?raw'
import unicorn from '~icons/fluent-emoji/unicorn?raw'
import gift from '~icons/fluent-emoji/wrapped-gift?raw'
import { COLORS } from '../../../ui/canvas'
import { drawSky, drawSprite, drawText, glow, mix, sprite, type Sprite } from '../../art'
import type { Stage } from '../../stage'
import { END_S, POP_S, type Look, type MonsterGame } from './simulation'

const LOOKS: Record<Look, Sprite> = {
  ogre: sprite(ogre),
  goblin: sprite(goblin),
  skull: sprite(skull),
  devil: sprite(devil),
  grump: sprite(grump),
  troll: sprite(troll),
  dragon: sprite(dragon),
  rabbit: sprite(rabbit),
  chick: sprite(chick),
  koala: sprite(koala),
  dog: sprite(dog),
  panda: sprite(panda),
  hamster: sprite(hamster),
  hedgehog: sprite(hedgehog),
  unicorn: sprite(unicorn),
}
const DISGUISES = { gift: sprite(gift), cloud: sprite(cloud) }
const COOKIE = sprite(biscuit)
const HEART = sprite(heart)
const FLOWER = sprite(flower)
const DROPS = sprite(drops)
const TROPHY = sprite(trophy)
const TONGUE = sprite(tongue)
const SHUSH = sprite(shush)
const LOUDSPEAKER = sprite(loudspeaker)

const TAU = 2 * Math.PI
const RING = 400
const HEARTS = 12
/** The scene around (0, 0) in its own units: the ring, and the life bar or the sign for silence below it. */
const SCENE = { width: 900, top: -455, bottom: 545 }

type Mood = 'bad' | 'good' | 'neutral'
const SKIES: Record<Mood, [string, string]> = { bad: ['#1c0420', '#8a1030'], good: ['#0d3a66', '#2fa08a'], neutral: ['#070b1f', '#24308a'] }

export function drawGame(stage: Stage, game: MonsterGame): void {
  const { ctx, width, height, top, bottom } = stage
  const visible = game.phase !== 'pause' && game.phase !== 'disguised'
  const mood: Mood = !visible ? 'neutral' : game.figure.bad ? 'bad' : 'good'
  drawSky(stage, 0, 0, SKIES[mood])
  const space = height - top - bottom
  const scale = Math.max(0.1, Math.min(width / SCENE.width, space / (SCENE.bottom - SCENE.top)))
  ctx.save()
  ctx.translate(width / 2, top + space / 2 - ((SCENE.top + SCENE.bottom) / 2) * scale)
  ctx.scale(scale, scale)
  if (mood === 'bad') drawMonster(stage, game)
  else if (mood === 'good') drawAnimal(stage, game)
  else drawWaiting(stage, game)
  game.particles.draw(stage)
  ctx.restore()
}

/** Jumps out a little too large and settles. */
const popSize = ({ phase, phaseS }: MonsterGame) => {
  if (phase !== 'pop') return 1
  const t = Math.min(1, phaseS / POP_S)
  return 0.35 + 0.65 * t + 0.25 * Math.sin(Math.PI * t)
}

function drawWaiting(stage: Stage, game: MonsterGame): void {
  const { timeS, calm } = stage
  glow(stage, COLORS.muted, (ctx) => ctx.arc(0, 0, RING - 20, 0, TAU), { fill: 'rgba(20, 28, 80, 0.7)', line: 8 })
  if (game.phase === 'disguised') {
    const wobble = calm ? 0 : Math.sin(timeS * 22) * 0.09 * Math.max(0, Math.sin(timeS * 5))
    drawSprite(stage, DISGUISES[game.figure.disguise!], 0, 0, 440 * Math.min(1, 0.4 + game.phaseS * 4), { angle: wobble })
  } else if (!game.waiting) drawText(stage, '?', 0, 10, { size: 260, color: COLORS.muted, alpha: 0.7 })
  if (game.waiting) drawSilence(stage, 0, game.phase === 'disguised' ? 455 : 0, game.phase === 'disguised' ? 170 : 420)
}

function drawSilence(stage: Stage, x: number, y: number, size: number): void {
  drawSprite(stage, SHUSH, x, y, size * (1 + 0.05 * Math.sin(stage.timeS * 6)))
}

/** Sharp spikes, a huge restless figure that shrinks with every scream, a ring that runs out. */
function drawMonster(stage: Stage, game: MonsterGame): void {
  const { ctx, timeS, calm } = stage
  const { phase, phaseS, power, figure } = game
  const fighting = phase === 'pop' || phase === 'active'
  const spikes = 18
  const turn = calm ? 0 : timeS * 0.25
  glow(
    stage,
    COLORS.hot,
    (path) => {
      for (let i = 0; i < spikes * 2; i++) {
        const angle = turn + (i * Math.PI) / spikes
        const radius = i % 2 ? 300 : 440 + (calm ? 0 : 14 * Math.sin(timeS * 9 + i * 2))
        path.lineTo(Math.sin(angle) * radius, -Math.cos(angle) * radius)
      }
      path.closePath()
    },
    { fill: '#3a0838', line: 9 },
  )
  const size = (figure.boss ? 930 : 540) * popSize(game)
  const sprite = LOOKS[figure.look]
  if (fighting) {
    const left = phase === 'pop' ? 1 : 1 - phaseS / game.limitS
    drawWaves(stage, power)
    const shake = calm ? 0 : power * 16
    const stomp = calm ? 0 : Math.sin(timeS * 7)
    drawSprite(stage, sprite, Math.sin(timeS * 71) * shake, Math.cos(timeS * 57) * shake - 10 * Math.abs(stomp), size * mix(0.6, 1, game.life), {
      angle: stomp * 0.07,
      squash: 1 - 0.12 * power,
    })
    ctx.save()
    ctx.lineCap = 'round'
    for (const [color, share] of [
      ['rgba(0, 0, 0, 0.55)', 1],
      [COLORS.gold, left],
    ] as const) {
      ctx.beginPath()
      ctx.arc(0, 0, RING, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, share))
      ctx.lineWidth = 30
      ctx.strokeStyle = color
      ctx.stroke()
    }
    ctx.restore()
    drawText(stage, String(game.prize), 0, -RING + 10, { size: 88, color: COLORS.gold, numbers: true })
    drawLife(stage, game.life, power)
    return
  }
  const t = Math.min(1, phaseS / END_S[phase as 'chased' | 'stolen'])
  if (phase === 'chased') {
    drawSprite(stage, sprite, 500 * t * t, -900 * t * t, size * 0.5 * (1 - 0.7 * t), { angle: calm ? 0 : t * 12, alpha: 1 - t * t })
    if (figure.boss) drawSprite(stage, TROPHY, 0, 20, 460 * t)
    drawGain(stage, game, t)
    return
  }
  // It sticks its tongue out, then runs away with the cookie.
  const run = Math.max(0, t - 0.6) / 0.4
  const x = 1500 * run * run
  drawSprite(stage, sprite, x, 0, size * 0.85, { angle: calm ? 0 : 0.12 * Math.sin(timeS * 16) })
  drawSprite(stage, COOKIE, x - 210, 190, 210)
  drawSprite(stage, TONGUE, x + 230, -210, 230)
}

/** Sound waves of the group from below. */
function drawWaves({ ctx, timeS }: Stage, power: number): void {
  if (power < 0.05) return
  ctx.save()
  ctx.strokeStyle = COLORS.loud
  ctx.lineCap = 'round'
  for (let i = 0; i < 4; i++) {
    const way = (timeS * 1.6 + i / 4) % 1
    ctx.globalAlpha = Math.min(1, power) * (1 - way)
    ctx.lineWidth = 8 + 22 * power
    ctx.beginPath()
    ctx.arc(0, 480, 90 + 520 * way, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6)
    ctx.stroke()
  }
  ctx.restore()
}

function drawLife(stage: Stage, life: number, power: number): void {
  const { ctx } = stage
  const [x, y, width, height] = [-190, 455, 480, 64]
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x - 10, y - 10, width + 20, height + 20, 42)
  ctx.fillStyle = '#070b1f'
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = COLORS.ink
  ctx.stroke()
  if (life > 0) {
    ctx.beginPath()
    ctx.roundRect(x, y, Math.max(height, width * life), height, height / 2)
    ctx.fillStyle = COLORS.hot
    ctx.fill()
  }
  ctx.restore()
  drawSprite(stage, LOUDSPEAKER, -285, y + height / 2, 150 * (1 + 0.35 * power + 0.06 * Math.sin(stage.timeS * 9)))
}

/** A round meadow with flowers, a small calm figure, hearts that light up one after the other while it is silent. */
function drawAnimal(stage: Stage, game: MonsterGame): void {
  const { ctx, timeS, calm } = stage
  const { phase, phaseS, figure } = game
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, RING - 45, 0, TAU)
  ctx.fillStyle = '#9be4ff'
  ctx.fill()
  ctx.clip()
  ctx.beginPath()
  ctx.ellipse(0, 330, 520, 230, 0, 0, TAU)
  ctx.fillStyle = '#4fbf4a'
  ctx.fill()
  ctx.restore()
  for (const [x, y, size] of [
    [-235, 175, 105],
    [235, 175, 105],
    [-150, 250, 80],
    [150, 250, 80],
  ] as const)
    drawSprite(stage, FLOWER, x, y, size, { angle: 0.08 * Math.sin(timeS * 1.5 + x) })

  const quiet = phase === 'pop' ? 0 : phase === 'active' ? phaseS / game.visitS : phase === 'happy' ? 1 : 0
  for (let i = 0; i < HEARTS; i++) {
    // The gap at the bottom is for the sign for silence.
    const angle = mix(-0.84, 0.84, i / (HEARTS - 1)) * Math.PI
    const lit = quiet * HEARTS >= i + 1 || quiet === 1
    drawSprite(stage, HEART, Math.sin(angle) * RING, -Math.cos(angle) * RING, lit ? 92 : 62, { alpha: lit ? 1 : 0.35 })
  }

  const sprite = LOOKS[figure.look]
  const size = 380 * popSize(game)
  if (phase === 'frightened') {
    const t = phaseS / END_S.frightened
    const run = Math.max(0, t - 0.25) / 0.75
    const hop = Math.abs(Math.sin(t * 16)) * 60
    drawSprite(stage, sprite, -1500 * run * run, 40 - hop, size * 0.85, { squash: calm ? 1 : 1 + 0.15 * Math.sin(t * 32) })
    drawSprite(stage, DROPS, 170 - 1500 * run * run, -150 - hop, 170)
    return
  }
  if (phase === 'happy') {
    const t = Math.min(1, phaseS / END_S.happy)
    drawSprite(stage, sprite, 0, 40 - Math.abs(Math.sin(t * TAU)) * 110, size * 1.1)
    drawGain(stage, game, t)
    return
  }
  // Noise makes it cower, already during the grace period: a warning.
  const fear = Math.max(game.fright, game.power)
  drawSprite(stage, sprite, calm ? 0 : Math.sin(timeS * 60) * 10 * fear, 40 + 40 * fear, size * (1 - 0.2 * fear), { squash: 1 + 0.03 * Math.sin(timeS * 2.5) })
  drawSilence(stage, 0, 465, 170 * (1 + 0.3 * fear))
}

const drawGain = (stage: Stage, { gained }: MonsterGame, t: number) =>
  drawText(stage, `+${gained}`, 0, -250 - 90 * t, { size: 150, color: COLORS.gold, numbers: true, alpha: Math.min(1, 3 - 3 * t) })
