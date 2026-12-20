<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { TracingAnswer, TracingData } from '@captchlm/shared'

const props = defineProps<{
  data: TracingData
  disabled: boolean
  result?: 'right' | 'wrong'
}>()
const emit = defineEmits<{ answer: [answer: TracingAnswer] }>()
const selected = ref<number>()

const canvas = ref<HTMLCanvasElement>()
const playing = ref(false)
const plays = ref(0)
let frameId = 0
let endedAt = 0
let delayMs: number | undefined

function draw(progress: number) {
  const element = canvas.value!
  const ctx = element.getContext('2d')!
  const { frames } = props.data
  const position = progress * (frames.length - 1)
  const index = Math.min(Math.floor(position), frames.length - 2)
  const fraction = position - index
  const x = 160 + 1120 * progress
  ctx.clearRect(0, 0, element.width, element.height)
  ctx.fillStyle = getComputedStyle(element).color
  const radiusY = 20 * element.clientWidth / element.clientHeight / 2
  frames[index].forEach((height, row) => {
    const y = height + (frames[index + 1][row] - height) * fraction
    ctx.beginPath()
    ctx.ellipse(x, y, 20, radiusY, 0, 0, Math.PI * 2)
    ctx.fill()
  })
}

function play() {
  plays.value++
  playing.value = true
  let startTime: number | undefined
  function frame(now: number) {
    startTime ??= now
    const progress = Math.min(1, (now - startTime) / props.data.durationMs)
    draw(progress)
    if (progress < 1) frameId = requestAnimationFrame(frame)
    else {
      playing.value = false
      endedAt = performance.now()
    }
  }
  frameId = requestAnimationFrame(frame)
}

onMounted(() => draw(0))
onUnmounted(() => cancelAnimationFrame(frameId))

function answer(choice: number) {
  selected.value = choice
  // 2回目からは不正解を見て考え直しているので、最初の回答だけを測る。
  delayMs ??= performance.now() - endedAt
  emit('answer', { choice, delayMs })
}
</script>

<template>
  <h1><span>{{ data.start }}</span>から出た点はどこに着く？</h1>
  <p>点が入れ替わるときと、近づいて戻るときがあります。</p>
  <div class="diagram" role="img" aria-label="左の A〜E から右の 1〜5 へ移動する5つの点">
    <canvas ref="canvas" width="1440" height="720"></canvas>
    <div v-for="(letter, index) in 'ABCDE'" :key="letter" class="row">
      <span :class="{ start: letter === data.start }">{{ letter }}</span>
      <span>{{ index + 1 }}</span>
    </div>
  </div>
  <button class="play" :disabled="disabled || playing || plays >= 2" @click="play">
    {{ playing ? '再生中…' : ['スタート', 'もう一度見る', '再生終了'][plays] }}
  </button>
  <div class="choices" :class="{ entering: selected === undefined }" role="group" aria-label="回答">
    <button
      v-for="(choice, index) in data.choices"
      :key="choice"
      :class="selected === choice && result"
      :style="{ animationDelay: selected === undefined ? index * 55 + 'ms' : undefined }"
      :disabled="disabled || playing || !plays"
      @click="answer(choice)"
    >{{ choice }}</button>
  </div>
</template>

<style scoped>
h1 {
  font-size: clamp(19px, 4.5vw, 27px);
  margin: 0;
}

h1 span {
  margin-right: .18em;
  color: var(--brand);
}

.diagram {
  position: relative;
  aspect-ratio: 2;
  margin: 16px 0;
  container-type: inline-size;
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

p {
  font-size: clamp(13px, 2.4vw, 15px);
  margin: 8px 0 0;
}

.play {
  color: var(--paper);
  background: var(--brand);
  margin-bottom: 18px;
}

.play:disabled, .choices button:disabled:not(.right, .wrong) {
  opacity: .5;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20%;
  padding: 0 .75%;
}

.row span {
  display: grid;
  place-items: center;
  width: 8.5cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  background: color-mix(in srgb, var(--ink) 7%, var(--paper));
  font-size: 4cqw;
  font-weight: bold;
}

.row .start {
  background: var(--brand);
  color: var(--paper);
}

.choices {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: clamp(7px, 2vw, 14px);
}

.choices button {
  aspect-ratio: 1;
  padding: 0;
  border-radius: clamp(14px, 4vw, 26px);
  font-size: clamp(20px, 5vw, 28px);
  color: var(--brand);
}

button.right {
  background: var(--success);
  color: var(--paper);
}

button.wrong {
  background: color-mix(in srgb, var(--error) 12%, var(--paper));
  color: var(--error);
}

@media (prefers-reduced-motion: no-preference) {
  button {
    transition: transform .4s cubic-bezier(.34, 1.56, .64, 1), background-color .2s;
  }

  .entering button {
    animation: rise .45s cubic-bezier(.34, 1.56, .64, 1) backwards;
  }

  @media (hover: hover) {
    button:enabled:hover {
      transform: scale(1.08) rotate(-3deg);
    }
  }

  button:enabled:active {
    transform: scale(.88);
    transition-duration: .1s;
  }

  button.right {
    animation: bounce .6s ease-out;
  }

  button.wrong {
    animation: press .35s ease-out;
  }
}

@keyframes rise {
  from { opacity: 0; transform: translateY(14px) scale(.85); }
}

@keyframes bounce {
  30% { transform: scale(1.16) rotate(-4deg); }
  60% { transform: scale(.95); }
}

@keyframes press {
  40% { transform: scale(.92); }
}

@media (max-width: 520px) {
  .diagram { aspect-ratio: 1.55; }
  .row span { font-size: 4.8cqw; }
}
</style>
