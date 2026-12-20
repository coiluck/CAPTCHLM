<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  fishing, isFishingOver, startFishing, stepFishing, type FishingAnswer, type FishingData,
} from '@captchlm/shared'

const props = defineProps<{
  data: FishingData
  disabled: boolean
  result?: 'right' | 'wrong'
}>()
const emit = defineEmits<{ answer: [answer: FishingAnswer] }>()

const canvas = ref<HTMLCanvasElement>()
const phase = ref<'ready' | 'fishing' | 'caught' | 'escaped'>('ready')
const secondsLeft = ref(fishing.limitTicks / fishing.ticksPerSecond)
// 押しているボタンの向き。両方押しているときは動かさない。
const held = ref<number[]>([])

const width = 960
const height = 560
const surface = 150
const state = startFishing()
const presses: FishingAnswer['presses'] = []
let colors: Record<'ink' | 'brand' | 'paper' | 'success' | 'error', string>
let frameId = 0
let lastTime = 0
// まだ進めていない刻み
let restTicks = 0
let finishedAt = 0
let fishX = width / 2
// 魚の向き。振り向くあいだは −1 と 1 のあいだの値になる。
let facing = 1

function toX(position: number) {
  return 90 + position * 7.8
}

interface Fish {
  x: number
  y: number
  scale: number
  tilt: number
}

// 魚の口の位置。drawFish と同じ順に、傾けてから拡大・反転する。
function mouthOf({ x, y, scale, tilt }: Fish) {
  return [x + 72 * Math.cos(tilt) * facing * scale, y + 72 * Math.sin(tilt) * scale] as const
}

function drawFish(ctx: CanvasRenderingContext2D, { x, y, scale, tilt }: Fish, now: number) {
  const wag = Math.sin(now / 90) * 12
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(facing * scale, scale)
  ctx.rotate(tilt)
  ctx.globalAlpha = phase.value === 'caught' ? 1 : .72
  ctx.fillStyle = phase.value === 'caught' ? colors.brand : colors.ink
  ctx.beginPath()
  ctx.moveTo(72, 0)
  ctx.quadraticCurveTo(30, -42, -40, -8)
  ctx.lineTo(-82, -32 + wag)
  ctx.quadraticCurveTo(-68, wag / 2, -82, 32 + wag)
  ctx.lineTo(-40, 8)
  ctx.quadraticCurveTo(30, 42, 72, 0)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = colors.paper
  ctx.beginPath()
  ctx.arc(42, -8, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawFloat(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(state.speed / 160)
  ctx.fillStyle = colors.paper
  ctx.beginPath()
  ctx.arc(0, -4, 24, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = colors.error
  ctx.beginPath()
  ctx.arc(0, -4, 24, Math.PI, 0)
  ctx.fill()
  ctx.strokeStyle = colors.ink
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(0, -4, 24, 0, Math.PI * 2)
  ctx.moveTo(0, -28)
  ctx.lineTo(0, -44)
  ctx.stroke()
  ctx.restore()
}

function draw(now: number) {
  const ctx = canvas.value!.getContext('2d')!
  const playing = phase.value === 'fishing'
  const inside = Math.abs(state.position - 50) <= fishing.zone
  ctx.fillStyle = '#f3f3fd'
  ctx.fillRect(0, 0, width, height)
  const water = ctx.createLinearGradient(0, surface, 0, height)
  water.addColorStop(0, '#b9b6f0')
  water.addColorStop(1, '#7672d8')
  ctx.fillStyle = water
  ctx.fillRect(0, surface, width, height)

  // 浮きをとどめる範囲
  const left = toX(50 - fishing.zone)
  const zoneWidth = toX(50 + fishing.zone) - left
  ctx.fillStyle = playing && !inside ? '#ffffff4d' : '#ffffff80'
  ctx.fillRect(left, surface, zoneWidth, height)
  ctx.fillStyle = playing && inside ? colors.success : '#1924492e'
  ctx.fillRect(left, surface - 5, zoneWidth, 10)

  const x = toX(state.position)
  const floatY = surface + Math.sin(now / 260) * 4
  const sinceEnd = (now - finishedAt) / 1000
  let fish: Fish
  if (phase.value === 'caught') {
    const jump = Math.min(1, sinceEnd / .9)
    fish = { x: x + jump * 60, y: 220 - Math.sin(jump * Math.PI * .6) * 130, scale: 1.25, tilt: -.5 + jump * .6 }
  } else {
    const away = phase.value === 'escaped' ? sinceEnd * 500 : 0
    fish = {
      x: fishX + Math.sign(facing) * away,
      y: 490 - state.progress * 270 + away * .3,
      scale: .9 + state.progress * .35,
      tilt: 0,
    }
  }

  // 竿の先から浮き、浮きから魚の口までの糸
  if (phase.value !== 'escaped') {
    const [mouthX, mouthY] = mouthOf(fish)
    ctx.strokeStyle = '#1924498c'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(width / 2, 0)
    if (phase.value === 'caught') {
      ctx.lineTo(mouthX, mouthY)
    } else {
      ctx.quadraticCurveTo((width / 2 + x) / 2, surface * .7, x, floatY - 26)
      ctx.moveTo(x, floatY + 12)
      // 魚が浅いところにいるときは、頭に重ならないように口の真上から下ろす。
      ctx.quadraticCurveTo(x + (mouthX - x) * state.progress, (surface + fish.y) / 2, mouthX, mouthY)
    }
    ctx.stroke()
  }
  drawFish(ctx, fish, now)
  if (phase.value !== 'caught') drawFloat(ctx, x, floatY)
}

function advance(elapsed: number) {
  const direction = held.value.length === 1 ? held.value[0] : 0
  restTicks += elapsed / 1000 * fishing.ticksPerSecond
  if (restTicks >= 1 && direction !== (presses.at(-1)?.[1] ?? 0)) presses.push([state.tick, direction])
  for (; restTicks >= 1 && !isFishingOver(state); restTicks--) stepFishing(state, props.data.pulls, direction)
  secondsLeft.value = Math.ceil((fishing.limitTicks - state.tick) / fishing.ticksPerSecond)
}

function frame(now: number) {
  // タブを隠していたあいだは進めない。
  const elapsed = Math.min(100, now - lastTime)
  lastTime = now
  if (phase.value === 'fishing') {
    advance(elapsed)
    if (isFishingOver(state)) {
      phase.value = state.progress >= 1 ? 'caught' : 'escaped'
      finishedAt = now
      emit('answer', { presses })
    }
  }
  fishX += (toX(state.position) - fishX) * (1 - Math.exp(-elapsed / 130))
  facing += ((state.force < 0 ? -1 : 1) - facing) * (1 - Math.exp(-elapsed / 75))
  draw(now)
  frameId = requestAnimationFrame(frame)
}

function hold(direction: number, on: boolean) {
  const others = held.value.filter(value => value !== direction)
  held.value = on ? [...others, direction] : others
}

function press(event: PointerEvent, direction: number) {
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  hold(direction, true)
}

const keys: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }
function pressKey(event: KeyboardEvent) {
  const direction = keys[event.key]
  if (!direction) return
  event.preventDefault()
  hold(direction, event.type === 'keydown')
}

function releaseAll() {
  held.value = []
}

onMounted(() => {
  const style = getComputedStyle(canvas.value!)
  const read = (name: string) => style.getPropertyValue(`--${name}`)
  colors = {
    ink: read('ink'), brand: read('brand'), paper: read('paper'), success: read('success'), error: read('error'),
  }
  frameId = requestAnimationFrame(frame)
  document.addEventListener('keydown', pressKey)
  document.addEventListener('keyup', pressKey)
  window.addEventListener('blur', releaseAll)
})
onUnmounted(() => {
  cancelAnimationFrame(frameId)
  document.removeEventListener('keydown', pressKey)
  document.removeEventListener('keyup', pressKey)
  window.removeEventListener('blur', releaseAll)
})
</script>

<template>
  <h1>浮きを<span>真ん中</span>にとどめて釣ろう</h1>
  <p>魚に引っぱられたら、反対のボタンを押し続けよう。明るいところにいるあいだ、魚が上がってきます。</p>
  <canvas ref="canvas" :width="width" :height="height" aria-label="魚に引かれて左右に動く浮き"></canvas>
  <div class="controls">
    <button
      v-for="direction in [-1, 1]" :key="direction"
      class="arrow" :class="{ held: held.includes(direction) }" :aria-label="direction < 0 ? '左へ引く' : '右へ引く'"
      @pointerdown="press($event, direction)" @lostpointercapture="hold(direction, false)" @contextmenu.prevent
    >{{ direction < 0 ? '←' : '→' }}</button>
    <button v-if="phase === 'ready'" class="start" :disabled="disabled" @click="phase = 'fishing'">スタート</button>
    <b v-else>あと {{ secondsLeft }}秒</b>
  </div>
</template>

<style scoped>
h1 {
  font-size: clamp(18px, 4.3vw, 27px);
  margin: 0;
}

h1 span {
  color: var(--brand);
}

p {
  font-size: clamp(13px, 2.4vw, 15px);
  margin: 8px 0 0;
  word-break: auto-phrase;
}

canvas {
  display: block;
  width: min(100%, 80svh, 560px);
  height: auto;
  margin: 16px auto 12px;
  border-radius: 24px;
}

.controls {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr;
  gap: 12px;
  align-items: center;
  width: min(100%, 560px);
  margin: 0 auto;
}

.controls button {
  min-height: 60px;
  padding: 0;
}

/* ← の次に → があるので、スタートと残り時間を真ん中の列に置く。 */
.controls > :last-child {
  grid-area: 1 / 2;
}

.arrow {
  font-size: 26px;
  line-height: 1;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.arrow:first-child {
  grid-area: 1 / 1;
}

.arrow + .arrow {
  grid-area: 1 / 3;
}

.held, .start {
  color: var(--paper);
  background: var(--brand);
}

b {
  font-variant-numeric: tabular-nums;
}

@media (prefers-reduced-motion: no-preference) {
  .arrow {
    transition: scale .25s cubic-bezier(.34, 1.56, .64, 1);
  }

  .held {
    scale: .92;
  }
}
</style>
