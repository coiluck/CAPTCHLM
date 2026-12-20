<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { dotPosition, dots, shapes, type DotsAnswer, type DotsData, type ShapeName } from '@captchlm/shared'

const props = defineProps<{
  data: DotsData
  disabled: boolean
  result?: 'right' | 'wrong'
  /** 回答したあとに見せる、正解の形の輪郭 */
  outline?: [x: number, y: number][]
}>()
const emit = defineEmits<{ answer: [answer: DotsAnswer] }>()

const labels: Record<ShapeName, string> = {
  circle: 'まる', triangle: 'さんかく', square: 'しかく', star: 'ほし', heart: 'ハート', cross: 'じゅうじ',
}
// --brand（#5650d9）を、ImageData の並び（ABGR）で書いたもの
const dotColor = 0xffd95056

const canvas = ref<HTMLCanvasElement>()
const selected = ref<ShapeName>()
const reversed = atob(props.data.reversed)
const flowX = Math.cos(props.data.flow) * dots.speed / 1000
const flowY = Math.sin(props.data.flow) * dots.speed / 1000
let image: ImageData
let pixels: Uint32Array
// 画面の点ごとの、候補の番号と生まれた時刻
let indexes: Uint32Array
let births: Float64Array
let frameId = 0
let revealedAt: number | undefined

function pick() {
  return Math.floor(Math.random() * dots.count)
}

// 1pxの点がにじまないように、canvas の解像度を画面に合わせる。
function resize(element: HTMLCanvasElement, width: number, now: number) {
  element.width = width
  element.height = Math.round(width * dots.height / dots.width)
  image = new ImageData(element.width, element.height)
  pixels = new Uint32Array(image.data.buffer)
  const count = Math.round(element.width * element.height / devicePixelRatio ** 2 * dots.density)
  indexes = Uint32Array.from({ length: count }, pick)
  // 点ごとに、生まれる時刻をずらす。
  births = Float64Array.from({ length: count }, () => now - Math.random() * dots.life)
}

function drawDots(scale: number, now: number) {
  const { width, height } = image
  const size = Math.max(1, Math.round(devicePixelRatio))
  pixels.fill(0)
  for (let i = 0; i < indexes.length; i++) {
    const lives = Math.floor((now - births[i]) / dots.life)
    if (lives > 0) {
      indexes[i] = pick()
      births[i] += lives * dots.life
    }
    const index = indexes[i]
    const { x, y } = dotPosition(index)
    const direction = reversed.charCodeAt(index >> 3) >> (index & 7) & 1 ? -1 : 1
    const time = (now - births[i] - dots.life / 2) * direction
    const left = Math.floor((x + flowX * time) * scale)
    const top = Math.floor((y + flowY * time) * scale)
    for (let row = Math.max(0, top); row < Math.min(height, top + size); row++) {
      for (let column = Math.max(0, left); column < Math.min(width, left + size); column++) {
        pixels[row * width + column] = dotColor
      }
    }
  }
}

function frame(now: number) {
  const element = canvas.value!
  const width = Math.round(element.clientWidth * devicePixelRatio)
  if (image?.width !== width) resize(element, width, now)
  const ctx = element.getContext('2d')!
  const scale = width / dots.width
  drawDots(scale, now)
  ctx.putImageData(image, 0, 0)

  if (props.outline) {
    // 正解の形を、点の下に塗る。
    revealedAt ??= now
    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    ctx.globalAlpha = Math.min(.35, (now - revealedAt) / 800)
    ctx.fillStyle = getComputedStyle(element).getPropertyValue('--success')
    ctx.beginPath()
    for (const [x, y] of props.outline) ctx.lineTo(x * scale, y * scale)
    ctx.fill()
    ctx.restore()
  }
  frameId = requestAnimationFrame(frame)
}

onMounted(() => frameId = requestAnimationFrame(frame))
onUnmounted(() => cancelAnimationFrame(frameId))

function answer(shape: ShapeName) {
  selected.value = shape
  emit('answer', { shape })
}
</script>

<template>
  <h1><span>浮かび上がる形</span>はどれ？</h1>
  <p>点がまわりと逆に流れているところが、形になっています。</p>
  <canvas ref="canvas" :width="dots.width" :height="dots.height" role="img" aria-label="一面に流れるたくさんの点"></canvas>
  <div class="choices" role="group" aria-label="回答">
    <button
      v-for="(label, shape) in labels"
      :key="shape"
      :class="selected === shape && result"
      :disabled="disabled"
      :aria-label="label"
      @click="answer(shape)"
    >
      <svg viewBox="-1.4 -1.4 2.8 2.8" aria-hidden="true"><polygon :points="shapes[shape].join(' ')" /></svg>
    </button>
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
  margin: 16px auto;
  border-radius: 24px;
  background: #f3f3fd;
}

.choices {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: clamp(7px, 2vw, 14px);
  max-width: 560px;
  margin: 0 auto;
}

.choices button {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  padding: 0;
  border-radius: clamp(14px, 4vw, 24px);
  color: var(--brand);
}

svg {
  width: 58%;
  fill: currentColor;
  stroke: currentColor;
  stroke-width: .24;
  stroke-linejoin: round;
}

.choices .right {
  color: var(--paper);
  background: var(--success);
}

.choices .wrong {
  color: var(--error);
  background: color-mix(in srgb, var(--error) 12%, var(--paper));
}

@media (max-width: 520px) {
  .choices {
    grid-template-columns: repeat(3, 1fr);
  }

  .choices button {
    aspect-ratio: 1.5;
  }

  svg {
    width: 38%;
  }
}

@media (prefers-reduced-motion: no-preference) {
  button {
    transition: scale .4s cubic-bezier(.34, 1.56, .64, 1), background-color .2s;
  }

  @media (hover: hover) {
    button:enabled:hover {
      scale: 1.08;
    }
  }

  button:enabled:active {
    scale: .88;
    transition-duration: .1s;
  }
}
</style>
