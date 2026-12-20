<script setup lang="ts">
import { ref, shallowRef, type Component } from 'vue'
import { useRouter } from 'vue-router'
import type { Action, Answer, Challenge, Verdict } from '@captchlm/shared'
import { actChallenge, issueChallenge, verifyChallenge } from '../api/challenges'
import { ApiError } from '../api/client'
import Tracing from '../challenges/Tracing.vue'
import Anamorphosis from '../challenges/Anamorphosis.vue'
import Net from '../challenges/Net.vue'
import Flashlight from '../challenges/Flashlight.vue'
import Fishing from '../challenges/Fishing.vue'
import Weight from '../challenges/Weight.vue'
import Pursuit from '../challenges/Pursuit.vue'
import Dots from '../challenges/Dots.vue'
import { questionCount, results } from '../results'

const views: Record<Challenge['type'], Component> = {
  tracing: Tracing, anamorphosis: Anamorphosis, net: Net, flashlight: Flashlight, fishing: Fishing, weight: Weight,
  pursuit: Pursuit, dots: Dots,
}
// 課題によって追加で渡すもの
const extras: Partial<Record<Challenge['type'], () => object>> = {
  net: () => ({ endStar: revealed.value.endStar }),
  flashlight: () => ({ act }),
  weight: () => ({ act, weights: revealed.value.weights }),
  dots: () => ({ outline: revealed.value.outline }),
}
const router = useRouter()

// 重複なしでランダムに選ぶ。
const rest = Object.keys(views) as Challenge['type'][]
const types = Array.from({ length: questionCount }, () => rest.splice(Math.floor(Math.random() * rest.length), 1)[0])
results.length = 0

const index = ref(0)
const current = shallowRef<Challenge>()
const phase = ref<'loading' | 'ready' | 'checking' | 'finished' | 'failed'>('loading')
const result = ref<'right' | 'wrong'>()
// 回答を締め切ったあとに見せるデータ
const revealed = shallowRef<Pick<Verdict, 'endStar' | 'weights' | 'outline'>>({})
const message = ref('')

function show(challenge?: Challenge) {
  result.value = undefined
  revealed.value = {}
  current.value = challenge
  phase.value = challenge ? 'ready' : 'failed'
  message.value = challenge ? '' : '問題を取得できませんでした。'
}

function issue(at: number) {
  return issueChallenge(types[at]).catch(() => undefined)
}

async function start() {
  current.value = undefined
  phase.value = 'loading'
  message.value = '読み込み中…'
  show(await issue(index.value))
}

function fail(error: unknown, fallback: string) {
  phase.value = 'failed'
  message.value = error instanceof ApiError && error.status === 410 ? '制限時間を過ぎました' : fallback
}

async function act(action: Action) {
  const challenge = current.value!
  try {
    return await actChallenge(challenge.challengeId, action)
  } catch (error) {
    // 回答したあとに届いた操作のエラーは無視する。
    if (challenge === current.value && phase.value === 'ready') fail(error, '通信できませんでした')
  }
}

async function verify(answer: Answer) {
  if (!current.value || phase.value !== 'ready') return
  const { challengeId, type } = current.value
  // 点群はドラッグのたびに判定するので、途中の不正解は知らせない。
  const quiet = type === 'anamorphosis'
  result.value = undefined
  phase.value = 'checking'
  if (!quiet) message.value = '判定中…'
  try {
    const { correct, attemptsLeft, signals, ...rest } = await verifyChallenge(challengeId, answer)
    revealed.value = rest
    if (correct || attemptsLeft === 0) {
      results.push({ type, passed: correct, signals })
      result.value = correct ? 'right' : 'wrong'
      phase.value = 'finished'
      message.value = correct ? '正解！' : quiet ? '時間切れ' : '不正解'
      next()
      return
    }
    phase.value = 'ready'
    if (quiet) return
    result.value = 'wrong'
    message.value = `不正解。あと${attemptsLeft}回挑戦できます`
  } catch (error) {
    fail(error, '判定結果を取得できませんでした')
  }
}

// 合否を少し見せてから進む。その間に次の問題を取得しておく。
async function next() {
  const pause = new Promise(resolve => setTimeout(resolve, 1300))
  if (results.length === questionCount) {
    await pause
    router.push('/result')
    return
  }
  const [challenge] = await Promise.all([issue(index.value + 1), pause])
  index.value++
  show(challenge)
}

// カードの高さを、前の問題から次の問題へなめらかに変える。
const card = ref<HTMLElement>()
function setHeight(section: Element) {
  card.value!.style.height = (section as HTMLElement).offsetHeight + 'px'
}

start()
</script>

<template>
  <main>
    <div class="top">
      <strong>CAPTCHLM</strong>
      <div class="progress">
        <span>{{ index + 1 }} / {{ questionCount }}</span>
        <i v-for="step in questionCount" :key="step" :class="{ reached: step <= index + 1 }" aria-hidden="true"></i>
      </div>
    </div>
    <div ref="card" class="card">
      <Transition
        name="switch" type="transition" mode="out-in"
        @before-leave="setHeight" @enter="setHeight" @after-enter="card!.style.height = ''"
      >
        <section :key="index" :class="[result, { playing: current }]">
          <component
            v-if="current"
            :is="views[current.type]"
            :key="current.challengeId"
            :data="current.data"
            :disabled="phase !== 'ready'"
            :result="result"
            v-bind="extras[current.type]?.()"
            @answer="verify"
          />
          <p role="status">{{ message }}</p>
          <button v-if="phase === 'failed'" @click="start">やり直す</button>
        </section>
      </Transition>
    </div>
  </main>
</template>
