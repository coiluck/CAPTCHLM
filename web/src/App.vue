<script setup lang="ts">
import { ref, shallowRef, type Component } from 'vue'
import type { Answer, Challenge } from '@captchlm/shared'
import { issueChallenge, verifyChallenge } from './api/challenges'
import { ApiError } from './api/client'
import Tracing from './challenges/Tracing.vue'
import Anamorphosis from './challenges/Anamorphosis.vue'
import Net from './challenges/Net.vue'

const views: Record<Challenge['type'], Component> = { tracing: Tracing, anamorphosis: Anamorphosis, net: Net }
const requested = new URLSearchParams(location.search).get('type')
const type = requested === 'tracing' || requested === 'net' ? requested : 'anamorphosis'
const current = shallowRef<Challenge>()
const phase = ref<'loading' | 'ready' | 'checking' | 'passed' | 'restart'>('loading')
const result = ref<'right' | 'wrong'>()
const endStar = shallowRef<number[]>()
const message = ref('')

async function start() {
  result.value = undefined
  endStar.value = undefined
  current.value = undefined
  phase.value = 'loading'
  message.value = '読み込み中…'
  try {
    current.value = await issueChallenge(type)
    phase.value = 'ready'
    message.value = ''
  } catch {
    phase.value = 'restart'
    message.value = '問題を取得できませんでした。'
  }
}

async function verify(answer: Answer) {
  if (!current.value || phase.value !== 'ready') return
  result.value = undefined
  phase.value = 'checking'
  message.value = '判定中…'
  try {
    const { correct, attemptsLeft, ...verdict } = await verifyChallenge(current.value.challengeId, answer)
    endStar.value = verdict.endStar
    result.value = correct ? 'right' : 'wrong'
    if (correct) {
      phase.value = 'passed'
      message.value = '正解！'
    } else if (attemptsLeft === 0) {
      phase.value = 'restart'
      message.value = type === 'net' ? '不正解。別の問題でもう一度挑戦しよう。' : '不正解。回答回数の上限に達しました。'
    } else {
      phase.value = 'ready'
      message.value = `不正解。あと${attemptsLeft}回挑戦できます。`
    }
  } catch (error) {
    phase.value = 'restart'
    message.value = error instanceof ApiError && error.status === 410
      ? '制限時間を過ぎました。'
      : '判定結果を取得できませんでした。'
  }
}

start()
</script>

<template>
  <main>
    <div class="top">
      <strong>CAPTCHLM</strong>
      <div class="progress">
        <span>1 / 3</span>
        <i v-for="step in 3" :key="step" aria-hidden="true"></i>
      </div>
    </div>
    <section :class="[result, { playing: current }]">
      <component
        v-if="current"
        :is="views[current.type]"
        :key="current.challengeId"
        :data="current.data"
        :disabled="phase !== 'ready'"
        :result="result"
        v-bind="current.type === 'net' ? { endStar } : {}"
        @answer="verify"
      />
      <p role="status">{{ message }}</p>
      <button v-if="phase === 'restart'" @click="start">やり直す</button>
    </section>
  </main>
</template>

<style>
:root {
  --ink: #192449;
  --paper: #fff;
  --brand: #5650d9;
  --success: #2eb89c;
  --error: #bc395a;
  --tint: color-mix(in srgb, var(--brand) 11%, var(--paper));
}

body {
  margin: 0;
  font-family: "Helvetica Neue", Arial, "Hiragino Sans", Meiryo, sans-serif;
  color: var(--ink);
  background: var(--tint);
}

body::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  background:
    radial-gradient(circle at 9% 9%, var(--paper) 1.6vmin, transparent calc(1.6vmin + 1px)),
    radial-gradient(circle at 90% 84%, var(--paper) 3vmin, transparent calc(3vmin + 1px)),
    radial-gradient(circle at 97% 16%, color-mix(in srgb, var(--success) 19%, var(--paper)) 21vmin, transparent calc(21vmin + 1px)),
    radial-gradient(circle at 4% 95%, color-mix(in srgb, var(--error) 17%, var(--paper)) 29vmin, transparent calc(29vmin + 1px));
}

#app {
  display: grid;
  place-items: center;
  min-height: 100svh;
}

main {
  width: min(640px, 92%);
  margin: 24px 0;
}

.top, .progress {
  display: flex;
  align-items: center;
}

.top {
  justify-content: space-between;
  margin: 0 4px 16px;
}

strong {
  font-size: 21px;
  font-weight: 900;
  letter-spacing: -.04em;
}

.progress {
  gap: 6px;
  font-size: 14px;
  font-weight: bold;
}

.progress span {
  margin-right: 6px;
}

.progress i {
  width: clamp(22px, 6vw, 36px);
  height: 6px;
  border-radius: 6px;
  background: rgb(from var(--brand) r g b / .17);
}

.progress i:first-of-type {
  background: var(--brand);
}

section {
  text-align: center;
  padding: clamp(18px, 5vw, 40px);
  border-radius: clamp(24px, 6vw, 40px);
  background: var(--paper);
  box-shadow: 0 14px 50px rgb(from var(--ink) r g b / .06);
}

button {
  border: 0;
  border-radius: 16px;
  padding: .8em 1.6em;
  font: inherit;
  font-weight: bold;
  color: var(--ink);
  background: var(--tint);
  cursor: pointer;
  touch-action: manipulation;
}

button:disabled {
  cursor: default;
}

button:focus-visible {
  outline: 3px solid var(--brand);
  outline-offset: 4px;
}

[role="status"] {
  font-weight: bold;
  margin: 18px 0 0;
  font-size: 15px;
  line-height: 1.5;
}

.playing {
  padding-bottom: 16px;
}

.playing [role="status"] {
  min-height: 1.5em;
}

[role="status"]:has(+ button) {
  margin-bottom: 14px;
}

.right [role="status"] {
  color: var(--success);
}

.wrong [role="status"] {
  color: var(--error);
}

@media (prefers-reduced-motion: no-preference) {
  section.wrong {
    animation: shake .32s ease-in-out;
  }

  .right [role="status"], .wrong [role="status"] {
    animation: feedback .3s ease-out;
  }
}

@keyframes shake {
  25% { transform: translateX(-3px); }
  55% { transform: translateX(2px); }
  80% { transform: translateX(-1px); }
}

@keyframes feedback {
  from { opacity: 0; transform: translateY(5px); }
}
</style>
