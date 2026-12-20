<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  isPursuitOver, pursuit, startPursuit, stepPursuit, type PursuitAnswer, type PursuitData,
} from '@captchlm/shared'

const props = defineProps<{
  data: PursuitData
  disabled: boolean
  result?: 'right' | 'wrong'
}>()
const emit = defineEmits<{ answer: [answer: PursuitAnswer] }>()

const canvas = ref<HTMLCanvasElement>()
const phase = ref<'ready' | 'playing' | 'caught' | 'escaped'>('ready')
const secondsLeft = ref(pursuit.limitTicks / pursuit.ticksPerSecond)

const { width, height } = pursuit
// 網の柄が伸びる向き
const handle = { x: .35, y: .94 }
const state = startPursuit(props.data)
const moves: PursuitAnswer['moves'] = []
let colors: Record<'ink' | 'brand' | 'paper' | 'success', string>
// 網の中心。指かマウスが動くまではない。
let net: { x: number, y: number } | undefined
let frameId = 0
let lastTime = 0
// まだ進めていない刻み
let restTicks = 0
let finishedAt = 0

function drawField(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f3f3fd'
  ctx.fillRect(0, 0, width, height)
  for (const [x, y, radiusX, radiusY, fill] of [[220, 690, 560, 250, '#d9f0ec'], [760, 720, 620, 240, '#c5e9e2']] as const) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const [pink, purple] = ['#e5b0bd', '#b9b6f0']
  for (const [x, y, size, fill] of [
    [110, 545, 13, pink], [265, 590, 16, purple], [520, 575, 12, pink], [700, 600, 16, pink], [865, 560, 13, purple],
  ] as const) {
    ctx.fillStyle = fill
    ctx.beginPath()
    for (let i = 0; i < 5; i++) {
      const angle = i / 5 * Math.PI * 2 - Math.PI / 2
      const petalX = x + Math.cos(angle) * size
      const petalY = y + Math.sin(angle) * size
      ctx.moveTo(petalX, petalY)
      ctx.arc(petalX, petalY, size * .72, 0, Math.PI * 2)
    }
    ctx.fill()
    ctx.fillStyle = colors.paper
    ctx.beginPath()
    ctx.arc(x, y, size * .6, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawNet(ctx: CanvasRenderingContext2D, x: number, y: number, now: number) {
  const caught = phase.value === 'caught'
  const inside = caught || phase.value === 'playing' && state.inside
  const sinceEnd = now - finishedAt
  const pop = caught ? 1 + .18 * Math.exp(-sinceEnd / 160) * Math.cos(sinceEnd / 60) : 1
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(pop, pop)
  ctx.lineCap = 'round'
  ctx.strokeStyle = colors.ink
  ctx.lineWidth = 14
  ctx.beginPath()
  ctx.moveTo(handle.x * pursuit.net, handle.y * pursuit.net)
  ctx.lineTo(handle.x * (pursuit.net + 130), handle.y * (pursuit.net + 130))
  ctx.stroke()

  ctx.globalAlpha = inside ? .28 : .6
  ctx.fillStyle = inside ? colors.success : colors.paper
  ctx.beginPath()
  ctx.arc(0, 0, pursuit.net, 0, Math.PI * 2)
  ctx.fill()
  // 網の目
  ctx.globalAlpha = .1
  ctx.lineWidth = 3
  ctx.beginPath()
  for (let offset = -66; offset <= 66; offset += 33) {
    const half = Math.sqrt(pursuit.net ** 2 - offset ** 2)
    ctx.moveTo(offset, -half)
    ctx.lineTo(offset, half)
    ctx.moveTo(-half, offset)
    ctx.lineTo(half, offset)
  }
  ctx.stroke()
  ctx.globalAlpha = 1

  // ふちがゲージになる。
  ctx.lineWidth = 16
  ctx.strokeStyle = '#a9adc4'
  ctx.beginPath()
  ctx.arc(0, 0, pursuit.net, 0, Math.PI * 2)
  ctx.stroke()
  if (state.progress > 0) {
    ctx.strokeStyle = colors.success
    ctx.beginPath()
    ctx.arc(0, 0, pursuit.net, -Math.PI / 2, Math.PI * (2 * Math.min(1, state.progress) - .5))
    ctx.stroke()
  }
  ctx.restore()
}

function drawButterfly(ctx: CanvasRenderingContext2D, x: number, y: number, now: number) {
  const flying = phase.value === 'playing' || phase.value === 'escaped'
  const flap = .35 + .65 * Math.abs(Math.cos(now / (flying ? 75 : 190)))
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.max(-.5, Math.min(.5, state.vx / 500)))
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side * flap, 1)
    ctx.fillStyle = '#8f8aec'
    ctx.beginPath()
    ctx.ellipse(21, 19, 21, 16, .7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = colors.brand
    ctx.beginPath()
    ctx.ellipse(28, -15, 31, 22, -.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = colors.paper
    ctx.beginPath()
    ctx.arc(34, -20, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.strokeStyle = colors.ink
  ctx.lineCap = 'round'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.moveTo(0, -16)
  ctx.lineTo(0, 22)
  ctx.stroke()
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(-11, -38)
  ctx.quadraticCurveTo(-8, -24, 0, -18)
  ctx.quadraticCurveTo(8, -24, 11, -38)
  ctx.stroke()
  ctx.restore()
}

function draw(now: number) {
  const ctx = canvas.value!.getContext('2d')!
  let { x, y } = state
  if (phase.value === 'escaped') y -= ((now - finishedAt) / 1000) ** 2 * 1400
  if (phase.value === 'caught') {
    // 網の真ん中に寄せる。
    const rate = Math.min(1, (now - finishedAt) / 250)
    x += (net!.x - x) * rate
    y += (net!.y - y) * rate
  }
  drawField(ctx)
  if (net) drawNet(ctx, net.x, net.y, now)
  drawButterfly(ctx, x, y, now)
}

function advance(elapsed: number) {
  const { x, y } = net!
  const last = moves.at(-1)
  restTicks += elapsed / 1000 * pursuit.ticksPerSecond
  if (restTicks >= 1 && (x !== last?.[1] || y !== last[2])) moves.push([state.tick, x, y])
  for (; restTicks >= 1 && !isPursuitOver(state); restTicks--) stepPursuit(state, props.data.turns, { x, y })
  secondsLeft.value = Math.ceil((pursuit.limitTicks - state.tick) / pursuit.ticksPerSecond)
}

function frame(now: number) {
  // タブを隠していたあいだは進めない。
  const elapsed = Math.min(100, now - lastTime)
  lastTime = now
  if (phase.value === 'playing') {
    advance(elapsed)
    if (isPursuitOver(state)) {
      phase.value = state.progress >= 1 ? 'caught' : 'escaped'
      finishedAt = now
      emit('answer', { moves })
    }
  } else if (phase.value === 'ready' && net && Math.hypot(net.x - state.x, net.y - state.y) <= pursuit.net) {
    phase.value = 'playing'
  }
  draw(now)
  frameId = requestAnimationFrame(frame)
}

function move(event: PointerEvent) {
  const touch = event.pointerType !== 'mouse'
  // キャンバスの外を指でなぞってスクロールしたときは、網を動かさない。
  if (phase.value === 'caught' || touch && event.target !== canvas.value) return
  const rect = canvas.value!.getBoundingClientRect()
  const scale = width / rect.width
  // 指で持つときは、ちょうちょが指に隠れないように、柄の先を持たせる。
  const length = touch ? pursuit.net + 30 * scale : 0
  net = {
    x: Math.round((event.clientX - rect.left) * scale - handle.x * length),
    y: Math.round((event.clientY - rect.top) * scale - handle.y * length),
  }
}

onMounted(() => {
  const style = getComputedStyle(canvas.value!)
  const read = (name: string) => style.getPropertyValue(`--${name}`)
  colors = { ink: read('ink'), brand: read('brand'), paper: read('paper'), success: read('success') }
  frameId = requestAnimationFrame(frame)
  window.addEventListener('pointermove', move)
})
onUnmounted(() => {
  cancelAnimationFrame(frameId)
  window.removeEventListener('pointermove', move)
})
</script>

<template>
  <h1>逃げる<span>ちょうちょ</span>をつかまえよう</h1>
  <p>網をかぶせるとスタート。飛びまわるちょうちょを、網の中に入れ続けよう。</p>
  <canvas
    ref="canvas" :width="width" :height="height" aria-label="飛びまわるちょうちょと、それを追いかける網"
    @pointerdown="move"
  ></canvas>
  <b>あと {{ secondsLeft }}秒</b>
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
  cursor: none;
  touch-action: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

b {
  font-variant-numeric: tabular-nums;
}
</style>
