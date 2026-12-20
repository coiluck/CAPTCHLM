<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { rotation, type AnamorphosisAnswer, type AnamorphosisData } from '@captchlm/shared'

const props = defineProps<{
  data: AnamorphosisData
  disabled: boolean
  result?: 'right' | 'wrong'
}>()
const emit = defineEmits<{ answer: [answer: AnamorphosisAnswer] }>()
const canvas = ref<HTMLCanvasElement>()
const angles = { ...props.data.start }
const colors = props.data.colors.map(rgb => '#' + rgb.toString(16).padStart(6, '0'))

function draw() {
  const ctx = canvas.value!.getContext('2d')!
  const project = rotation(angles)
  ctx.clearRect(0, 0, 800, 800)
  props.data.points.forEach((point, i) => {
    const [x, y] = project(point)
    ctx.fillStyle = colors[i]
    ctx.fillRect(Math.round(395 + x * .39), Math.round(395 + y * .39), 10, 10)
  })
}

onMounted(draw)
onUnmounted(() => clearTimeout(timer))

let previous: PointerEvent
let timer: ReturnType<typeof setTimeout> | undefined
let waiting = false
// 人間らしさを測るための、これまでのドラッグの記録
let moves = 0
let degrees = 0
const pauses: number[] = []
let releasedAt: number | undefined

// ドラッグの手が止まったら、今の向きを判定に出す。前の判定中なら、終わってから出す。
function check() {
  waiting = props.disabled
  if (!waiting) emit('answer', { ...angles, moves, degrees, pauses })
}

watch(() => props.disabled, () => {
  if (waiting) check()
})

function start(event: PointerEvent) {
  if (!props.result && event.isPrimary && event.button === 0) {
    previous = event
    canvas.value!.setPointerCapture(event.pointerId)
    if (releasedAt !== undefined) pauses.push(event.timeStamp - releasedAt)
  }
}

function release(event: PointerEvent) {
  releasedAt = event.timeStamp
}

function clamp(angle: number) {
  return Math.max(-90, Math.min(90, angle))
}

function drag(event: PointerEvent) {
  const element = canvas.value!
  if (props.result || !event.isPrimary || !element.hasPointerCapture(event.pointerId)) return
  const scale = 110 / element.clientWidth
  const dx = event.clientX - previous.clientX
  const dy = event.clientY - previous.clientY
  previous = event
  moves++
  degrees += scale * Math.hypot(dx, dy)
  angles.x = clamp(angles.x - scale * dy)
  angles.y = clamp(angles.y + scale * dx)
  draw()
  clearTimeout(timer)
  timer = setTimeout(check, 300)
}
</script>

<template>
  <h1><span>画像</span>を完成させよう</h1>
  <p>ドラッグして、絵がくっきり見える向きを探そう。</p>
  <canvas
    ref="canvas" width="800" height="800" aria-label="ドラッグで回転する点群"
    :class="{ done: result }" @pointerdown="start" @pointermove="drag" @lostpointercapture="release"
  ></canvas>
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
  width: min(100%, 46svh, 380px);
  height: auto;
  margin: 16px auto;
  background: color-mix(in srgb, var(--tint) 48%, var(--paper));
  border-radius: 50%;
  touch-action: none;
  cursor: grab;
}

canvas:active {
  cursor: grabbing;
}

canvas.done {
  cursor: default;
}
</style>
