<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { WeightAction, WeightActionResult, WeightAnswer, WeightData } from '@captchlm/shared'

interface Point {
  x: number
  y: number
}

const props = defineProps<{
  data: WeightData
  disabled: boolean
  result?: 'right' | 'wrong'
  act: (action: WeightAction) => Promise<WeightActionResult | undefined>
  weights?: number[]
}>()
const emit = defineEmits<{ answer: [answer: WeightAnswer] }>()

const canvas = ref<HTMLCanvasElement>()
const exhausted = ref(false)
const width = 960
const height = 560
const size = 112
const { homes, tray } = props.data
// 台の上の枠。下の辺は台の上面にそろえる。
const frameBox = { width: 200, height: 186 }
const frameLeft = tray.x - frameBox.width / 2
const frameTop = tray.y + size / 2 - frameBox.height

// 箱を from から to へ、length ミリ秒かけて動かす。
const boxes = homes.map(home => ({ ...home, from: home, to: home, start: 0, length: 1 }))
interface Pull {
  box: number
  finger: Point
  released: boolean
  placed: boolean
  /** 次の問い合わせまでの待ち時間を終わらせる */
  wake?: () => void
}

// 引いている箱。離したあとも、Worker の返事が来るか、次の箱をつかむまでは残る。
let pulling: Pull | undefined
let placed = false
// 前の箱を離したことが Worker に届いてから、次の箱の問い合わせを始める。
let queue = Promise.resolve()
let colors: Record<'ink' | 'brand' | 'paper' | 'success' | 'error', string>
let frameId = 0

function glide(index: number, to: Point, length: number) {
  const { x, y } = boxes[index]
  Object.assign(boxes[index], { from: { x, y }, to, start: performance.now(), length })
}

// 見えている箱の全体が枠の内側にあるか。このときに離すと回答になる。
function isInFrame({ x, y }: Point) {
  return x - size / 2 >= frameLeft && x + size / 2 <= frameLeft + frameBox.width
    && y - size / 2 >= frameTop && y + size / 2 <= frameTop + frameBox.height
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.fill()
}

function drawTray(ctx: CanvasRenderingContext2D) {
  const ready = placed || pulling && isInFrame(boxes[pulling.box])
  const color = props.result === 'wrong' ? colors.error : props.result || ready ? colors.success : '#b9b6f0'
  fillRound(ctx, tray.x - 130, tray.y + size / 2, 260, 18, 9, color)
  fillRound(ctx, tray.x - 8, tray.y + size / 2 + 14, 16, 26, 4, color)
  if (placed || props.result) return
  ctx.setLineDash([10, 10])
  ctx.lineWidth = 4
  ctx.strokeStyle = ready ? colors.success : '#c9c7f2'
  ctx.beginPath()
  ctx.roundRect(frameLeft, frameTop, frameBox.width, frameBox.height, 24)
  ctx.stroke()
  ctx.setLineDash([])
}

function drawBox(ctx: CanvasRenderingContext2D, index: number) {
  const { x, y } = boxes[index]
  const lift = Math.min(1, (homes[index].y - y) / 300)
  ctx.globalAlpha = .16 - lift * .1
  ctx.fillStyle = colors.ink
  ctx.beginPath()
  ctx.ellipse(x, homes[index].y + 60, 58 - lift * 14, 9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  if (index === pulling?.box) {
    const { finger } = pulling
    // 指と箱をつなぐゴムひも。伸びるほど細くなる。
    ctx.strokeStyle = colors.ink
    ctx.lineWidth = Math.max(3, 9 - Math.hypot(finger.x - x, finger.y - y) / 45)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(finger.x, finger.y)
    ctx.stroke()
  }
  fillRound(ctx, x - size / 2, y - size / 2, size, size, 20, colors.brand)
  fillRound(ctx, x - size / 2 + 12, y - size / 2 + 12, size - 24, 12, 6, '#ffffff47')
  if (props.weights) {
    ctx.fillStyle = colors.paper
    ctx.font = 'bold 34px "Helvetica Neue", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`${props.weights[index]}kg`, x, y + 18)
  } else {
    ctx.strokeStyle = colors.paper
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.arc(x, y + 8, 13, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function frame(now: number) {
  const ctx = canvas.value!.getContext('2d')!
  for (const box of boxes) {
    const t = Math.max(0, Math.min(1, (now - box.start) / box.length))
    box.x = box.from.x + (box.to.x - box.from.x) * t
    box.y = box.from.y + (box.to.y - box.from.y) * t
  }
  ctx.fillStyle = '#f3f3fd'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#dcdaf7'
  ctx.fillRect(0, 496, width, height)
  drawTray(ctx)
  // 引いている箱を手前に描く。
  homes.forEach((_, index) => index !== pulling?.box && drawBox(ctx, index))
  if (pulling) {
    drawBox(ctx, pulling.box)
    ctx.fillStyle = colors.paper
    ctx.strokeStyle = colors.ink
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(pulling.finger.x, pulling.finger.y, 13, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  frameId = requestAnimationFrame(frame)
}

// 引いているあいだ、0.1秒以上の間隔をあけて箱の位置を問い合わせる。離したら、待たずにすぐ知らせる。
async function pull(held: Pull) {
  const { box } = held
  let repliedAt = performance.now()
  while (true) {
    const release = held.released
    const pause = new Promise<void>(resolve => {
      held.wake = resolve
      setTimeout(resolve, 100)
    })
    const result = await props.act({ box, ...held.finger, release })
    if (!result || held.placed || props.disabled || !canvas.value) break
    const { x, y, actionsLeft } = result
    const interval = performance.now() - repliedAt
    repliedAt += interval
    if (release) glide(box, homes[box], 260)
    // 次の返事が来る前に止まらないように、返事の間隔より少し長くかけて動かす。
    else glide(box, { x, y }, Math.min(300, interval * 1.1))
    if (!actionsLeft) {
      exhausted.value = true
      emit('answer', { box: null })
    }
    if (release || !actionsLeft) break
    await pause
    if (held.placed) break
  }
  if (pulling === held) pulling = undefined
}

function locate(event: PointerEvent): Point {
  const scale = width / canvas.value!.clientWidth
  return {
    x: Math.max(0, Math.min(width, event.offsetX * scale)),
    y: Math.max(0, Math.min(height, event.offsetY * scale)),
  }
}

function grab(event: PointerEvent) {
  if (props.disabled || !event.isPrimary || event.button !== 0) return
  if (placed || pulling && !pulling.released) return
  const point = locate(event)
  const reach = size / 2 + 14
  const index = boxes.findIndex(({ x, y }) => Math.abs(x - point.x) < reach && Math.abs(y - point.y) < reach)
  if (index < 0) return
  canvas.value!.setPointerCapture(event.pointerId)
  const held: Pull = { box: index, finger: point, released: false, placed: false }
  pulling = held
  queue = queue.then(() => pull(held))
}

function move(event: PointerEvent) {
  if (pulling && !pulling.released && event.isPrimary) pulling.finger = locate(event)
}

function release() {
  if (!pulling || pulling.released) return
  const held = pulling
  held.released = true
  if (isInFrame(boxes[held.box])) {
    held.placed = placed = true
    pulling = undefined
    glide(held.box, tray, 160)
    emit('answer', { box: held.box })
  }
  held.wake?.()
}

onMounted(() => {
  const style = getComputedStyle(canvas.value!)
  const read = (name: string) => style.getPropertyValue(`--${name}`)
  colors = {
    ink: read('ink'), brand: read('brand'), paper: read('paper'), success: read('success'), error: read('error'),
  }
  frameId = requestAnimationFrame(frame)
})
onUnmounted(() => cancelAnimationFrame(frameId))
</script>

<template>
  <h1>いちばん<span>重い</span>箱を台にのせよう</h1>
  <p>重い箱ほど、遅れてついてきます。引っぱって比べて、台の上で離そう。</p>
  <div class="stage">
    <canvas
      ref="canvas" :width="width" :height="height" aria-label="重さの違う3つの箱と、上にある台"
      :class="{ done: result }" @pointerdown="grab" @pointermove="move" @lostpointercapture="release"
    ></canvas>
    <span v-if="exhausted">時間切れ</span>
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

.stage {
  position: relative;
  width: min(100%, 80svh, 560px);
  margin: 16px auto 0;
  border-radius: 24px;
  overflow: hidden;
}

.stage span {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-weight: bold;
  pointer-events: none;
}

canvas {
  display: block;
  width: 100%;
  height: auto;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  cursor: grab;
}

canvas:active {
  cursor: grabbing;
}

canvas.done {
  cursor: default;
}
</style>
