<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { NetAnswer, NetData } from '@captchlm/shared'

const props = defineProps<{
  data: NetData
  disabled: boolean
  result?: 'right' | 'wrong'
  endStar?: number[]
}>()
const emit = defineEmits<{ answer: [answer: NetAnswer] }>()

const canvas = ref<HTMLCanvasElement>()
const phase = ref<'ready' | 'playing' | 'done'>('ready')
const duration = props.data.durationMs
let startTime: number | undefined
let taps: number[] = []
let frameId = 0

const width = 960
const height = 640

function trace(ctx: CanvasRenderingContext2D, points: number[]) {
  ctx.beginPath()
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
}

function drawStar(ctx: CanvasRenderingContext2D, points: number[], opacity: number) {
  trace(ctx, points)
  ctx.globalAlpha = opacity
  ctx.fillStyle = '#f0a91b'
  ctx.fill()
  ctx.globalAlpha = 1
}

function draw(now: number) {
  const element = canvas.value!
  const ctx = element.getContext('2d')!
  const style = getComputedStyle(element)
  const brand = style.getPropertyValue('--brand')
  const paper = style.getPropertyValue('--paper')
  const { frames, star, starMs } = props.data

  ctx.clearRect(0, 0, width, height)
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.strokeStyle = style.color
  for (const [shade, ...points] of frames[Math.round(now / duration * (frames.length - 1))]) {
    trace(ctx, points)
    ctx.fillStyle = paper
    ctx.fill()
    ctx.globalAlpha = shade / 100
    ctx.fillStyle = brand
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.stroke()
  }
  if (phase.value === 'playing' && now < starMs) {
    drawStar(ctx, star, Math.min(1, now / 150, (starMs - now) / 200))
  }
  if (props.endStar) drawStar(ctx, props.endStar, 1)

  // タップした合図の輪
  const sinceTap = (now - (taps.at(-1) ?? -Infinity)) / 350
  if (sinceTap < 1) {
    ctx.globalAlpha = .6 * (1 - sinceTap)
    ctx.strokeStyle = brand
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.arc(width / 2, height / 2, 240 + 60 * sinceTap, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
}

function play() {
  phase.value = 'playing'
  function frame(now: number) {
    startTime ??= now
    const elapsed = now - startTime
    draw(Math.min(elapsed, duration))
    if (elapsed < duration) {
      frameId = requestAnimationFrame(frame)
    } else {
      phase.value = 'done'
      emit('answer', { taps })
    }
  }
  frameId = requestAnimationFrame(frame)
}

function tap(event: Event) {
  if (phase.value !== 'playing' || startTime === undefined) return
  taps.push(Math.round(event.timeStamp - startTime))
}

function press(event: PointerEvent) {
  if (event.isPrimary && event.button === 0) tap(event)
}

function pressKey(event: KeyboardEvent) {
  if (event.code !== 'Space' || phase.value !== 'playing') return
  event.preventDefault()
  if (!event.repeat) tap(event)
}

// 判定が出たら★の場所を見せる。
watch(() => props.endStar, () => draw(duration))

onMounted(() => {
  draw(0)
  document.addEventListener('keydown', pressKey)
})
onUnmounted(() => {
  cancelAnimationFrame(frameId)
  document.removeEventListener('keydown', pressKey)
})
</script>

<template>
  <h1><span>★</span>が上に来たらタップ！</h1>
  <p>転がっているあいだ、★の面が上に来るたびに立方体をタップしよう。</p>
  <canvas
    ref="canvas" :width="width" :height="height" aria-label="展開図を組み立てた、転がる立方体"
    :class="phase" @pointerdown="press"
  ></canvas>
  <button v-if="phase !== 'done'" :disabled="disabled || phase === 'playing'" @click="play">
    {{ phase === 'playing' ? '再生中…' : 'スタート' }}
  </button>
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
}

canvas {
  display: block;
  width: min(100%, 480px);
  height: auto;
  margin: 12px auto;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.playing {
  cursor: pointer;
}

button {
  color: var(--paper);
  background: var(--brand);
}

button:disabled {
  opacity: .5;
}
</style>
