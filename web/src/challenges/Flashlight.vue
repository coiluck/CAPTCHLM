<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  actionLimit,
  type FlashlightAction, type FlashlightActionResult, type FlashlightAnswer, type FlashlightData,
} from '@captchlm/shared'

const props = defineProps<{
  data: FlashlightData
  disabled: boolean
  result?: 'right' | 'wrong'
  act: (action: FlashlightAction) => Promise<FlashlightActionResult | undefined>
}>()
const emit = defineEmits<{ answer: [answer: FlashlightAnswer] }>()

const canvas = ref<HTMLCanvasElement>()
const actionsLeft = ref(actionLimit)
const width = 800
const height = 640

const cellSize = 4
// 光が1ミリ秒に動ける距離。worker/src/challenges/flashlight.ts の lightSpeed とそろえる。
const lightSpeed = 1.5

// これまでに受け取ったマス。1マスを1ピクセルで描いておく。
const seen = new OffscreenCanvas(width / cellSize, height / cellSize).getContext('2d')!
let target: FlashlightAction | undefined
// 光を向けている位置
let light: FlashlightAction | undefined
// 画面に描く光の位置。Worker の返事を待たずに、light へなめらかに近づける。
let shown: FlashlightAction | undefined
let looking = false
let frameId = 0
let frameTime = 0
// 見えている物を押した位置。そのまま離したら回答にする。
let pressed: FlashlightAnswer | undefined

function draw() {
  const ctx = canvas.value!.getContext('2d')!
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, width, height)
  if (!shown || !actionsLeft.value) return

  const { radius } = props.data
  const glow = ctx.createRadialGradient(shown.x, shown.y, 0, shown.x, shown.y, radius)
  glow.addColorStop(0, '#fffbe8')
  glow.addColorStop(.7, '#ffe9a3')
  glow.addColorStop(1, '#ffe9a300')
  ctx.fillStyle = glow
  ctx.fillRect(shown.x - radius, shown.y - radius, radius * 2, radius * 2)
  // 光が当たっているところにだけ物を描く。
  ctx.globalCompositeOperation = 'source-atop'
  ctx.drawImage(seen.canvas, 0, 0, width, height)
}

function glide(now: number) {
  const elapsed = Math.max(0, now - frameTime)
  frameTime = now
  const dx = light!.x - shown!.x
  const dy = light!.y - shown!.y
  const distance = Math.hypot(dx, dy)
  const arrived = distance < .5
  const step = arrived ? 1 : Math.min(1 - Math.exp(-elapsed / 50), lightSpeed * elapsed / distance)
  shown = arrived ? light : { x: shown!.x + dx * step, y: shown!.y + dy * step }
  draw()
  frameId = arrived ? 0 : requestAnimationFrame(glide)
}

// 光が向けた位置に着くまで、0.1秒以上の間隔をあけて、見えるマスを問い合わせる。
async function look() {
  if (looking) return
  looking = true
  while (target && !props.disabled) {
    const goal = target
    const pause = new Promise(resolve => setTimeout(resolve, 100))
    const result = await props.act(goal)
    if (!result || props.disabled || !canvas.value) break
    actionsLeft.value = result.actionsLeft
    for (const cell of result.cells) {
      seen.fillRect(cell % seen.canvas.width, Math.floor(cell / seen.canvas.width), 1, 1)
    }
    draw()
    const { x, y } = result.light
    if (target === goal && x === goal.x && y === goal.y) target = undefined
    // 電池が切れたら、最後に照らした場所を回答にする。
    if (!result.actionsLeft) emit('answer', result.light)
    await pause
  }
  looking = false
}

// 細い物も押しやすいように、少し外側まで受け付ける。
function isOnItem({ x, y }: FlashlightAnswer) {
  if (!shown || Math.hypot(x - shown.x, y - shown.y) > props.data.radius) return false
  const [column, row] = [x, y].map(value => Math.floor(value / cellSize))
  return seen.getImageData(column - 4, row - 4, 9, 9).data.some(Boolean)
}

function locate(event: PointerEvent) {
  const scale = width / canvas.value!.clientWidth
  return {
    x: Math.max(0, Math.min(width, event.offsetX * scale)),
    y: Math.max(0, Math.min(height, event.offsetY * scale)),
  }
}

function move(event: PointerEvent) {
  if (props.disabled || !event.isPrimary) return
  const point = locate(event)
  // 押したときの手ぶれでは動かさない。
  if (pressed && Math.hypot(point.x - pressed.x, point.y - pressed.y) < 15) return
  pressed = undefined
  target = light = point
  shown ??= point
  if (!frameId) {
    frameTime = performance.now()
    frameId = requestAnimationFrame(glide)
  }
  look()
}

function press(event: PointerEvent) {
  if (props.disabled || !event.isPrimary || event.button !== 0) return
  canvas.value!.setPointerCapture(event.pointerId)
  const point = locate(event)
  if (isOnItem(point)) {
    pressed = point
  } else {
    move(event)
  }
}

function release() {
  if (pressed && !props.disabled) emit('answer', pressed)
  pressed = undefined
}

onMounted(() => {
  seen.fillStyle = getComputedStyle(canvas.value!).getPropertyValue('--brand')
})
onUnmounted(() => cancelAnimationFrame(frameId))
</script>

<template>
  <h1>暗闇から<span>鍵</span>を探そう</h1>
  <p>ライトを動かして、鍵を見つけたらタップしよう。</p>
  <div class="dark">
    <canvas
      ref="canvas" :width="width" :height="height" aria-label="ライトの周りだけが見える暗闇"
      :class="{ done: result }" @pointermove="move" @pointerdown="press" @pointerup="release"
      @pointercancel="pressed = undefined"
    ></canvas>
    <span v-if="!actionsLeft">電池切れ</span>
  </div>
  <div class="battery" :class="{ low: actionsLeft < actionLimit / 4 }">
    電池<i><b :style="{ width: actionsLeft / actionLimit * 100 + '%' }"></b></i>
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
}

.dark {
  position: relative;
  width: min(100%, 60svh, 480px);
  margin: 16px auto 12px;
  border-radius: 24px;
  overflow: hidden;
  background: var(--ink);
}

.dark span {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-weight: bold;
  color: var(--paper);
  pointer-events: none;
}

canvas {
  display: block;
  width: 100%;
  height: auto;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  cursor: crosshair;
}

canvas.done {
  cursor: default;
}

.battery {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13px;
  font-weight: bold;
}

.battery i {
  width: 120px;
  height: 8px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--tint);
}

.battery b {
  display: block;
  height: 100%;
  border-radius: 8px;
  background: var(--brand);
}

.low b {
  background: var(--error);
}

@media (prefers-reduced-motion: no-preference) {
  .battery b {
    transition: width .2s ease-out, background-color .4s ease-out;
  }
}
</style>
