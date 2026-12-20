<script setup lang="ts">
import { useRouter } from 'vue-router'
import { signalRanges, type Challenge, type Signal } from '@captchlm/shared'
import { results } from '../results'

const router = useRouter()

const titles: Record<Challenge['type'], string> = {
  tracing: 'Aから出た点はどこに着く？',
  anamorphosis: '画像を完成させよう',
  net: '★が上に来たらタップ！',
  flashlight: '暗闇から鍵を探そう',
  fishing: '浮きを真ん中にとどめて釣ろう',
  weight: 'いちばん重い箱を台にのせよう',
  pursuit: '逃げるちょうちょをつかまえよう',
  dots: '浮かび上がる形はどれ？',
}

const seconds = (value: number) => `${Math.round(value / 100) / 10}秒`
const rulers: Record<Signal['name'], {
  label: string
  format: (value: number) => string
  /** 人間らしい値とAIらしい値の境目。なければ目盛りを出さない。 */
  range?: readonly [number, number]
  /** 値を目盛りに置けないときに、AIらしい範囲の真ん中に出す言葉 */
  phrase?: (value: number) => string
}> = {
  answerDelay: { label: '再生が終わってから回答まで', format: seconds, range: signalRanges.answerDelay },
  dragStep: { label: '1回の動きで回した角度', format: value => `${value}度`, range: signalRanges.dragStep },
  dragPause: { label: '次のドラッグまでの間', format: seconds, range: signalRanges.dragPause },
  tapDelay: { label: '★が上に来てから押すまで', format: seconds, range: signalRanges.tapDelay },
  tapMissed: {
    label: '★が上に来てから押すまで', format: seconds, range: signalRanges.tapDelay,
    phrase: value => `${value}回押せず`,
  },
  tapSpread: { label: '押すまでの時間のばらつき', format: seconds, phrase: () => '毎回ほぼ同じ' },
  lightStopped: { label: '光が止まっていた割合', format: value => `${value}%`, range: signalRanges.lightStopped },
  keyDelay: { label: '鍵を照らしてから押すまで', format: seconds, range: signalRanges.keyDelay },
  reelDelay: { label: '外へ引かれてから反対のボタンを押すまで', format: seconds, range: signalRanges.reelDelay },
  totalTooShort: {
    label: '出題から回答まで', format: seconds, phrase: value => `${seconds(value)}（遊ぶより早い）`,
  },
  boxesLeft: { label: '引いて比べなかった箱', format: value => `${value}個`, range: signalRanges.boxesLeft },
  pullStep: { label: '指が0.1秒に動いた幅（画面の幅に対して）', format: value => `${value}%`, range: signalRanges.pullStep },
  netStopped: { label: '網が止まっていた割合', format: value => `${value}%`, range: signalRanges.netStopped },
  netTooClose: {
    label: 'ちょうちょと網の中心のずれ（網の半径に対して）', format: value => `${value}%`,
    phrase: value => `平均${value}%（ぴったりすぎる）`,
  },
  shapeDelay: { label: '出題から回答まで', format: seconds, range: signalRanges.shapeDelay },
}

function measure({ name, value }: Signal) {
  const { label, format, range, phrase } = rulers[name]
  const [human, ai] = range ?? [1, 2]
  const percent = (amount: number) => Math.max(2, Math.min(98, amount / (ai * 1.5) * 100)) + '%'
  return {
    label,
    text: phrase ? phrase(value) : format(value),
    ticks: range?.map(format),
    style: { '--human': percent(human), '--ai': percent(ai), '--at': percent(phrase ? ai * 1.25 : value) },
  }
}

function mean(values: number[]) {
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

const questions = results.map(({ type, passed, signals }) => ({
  title: titles[type],
  passed,
  // 測れる操作がなかった問題は、全体の平均に入れない。
  ai: signals.length ? mean(signals.map(signal => signal.ai)) : undefined,
  rulers: signals.map(measure),
}))
const passedCount = questions.filter(question => question.passed).length
const ai = mean(questions.flatMap(question => question.ai ?? []))
const verdict = ai < 20 ? 'どう見ても人間' : ai < 50 ? 'たぶん人間' : ai < 80 ? 'ちょっとAIっぽい' : 'ほぼAI'
</script>

<template>
  <main>
    <div class="top"><strong>CAPTCHLM</strong></div>
    <section>
      <div class="head">
        <div>
          <h2>正解</h2>
          <p class="figure">{{ passedCount }}<small>/ {{ questions.length }}</small></p>
          <p class="marks" aria-hidden="true">
            <i v-for="(question, i) in questions" :key="i" class="mark" :class="{ wrong: !question.passed }"></i>
          </p>
        </div>
        <div>
          <h2>AIらしさ</h2>
          <p class="figure"><span class="count" :style="{ '--count': ai }"></span><small>%</small></p>
          <h1>{{ verdict }}</h1>
        </div>
      </div>

      <div v-for="(question, i) in questions" :key="i" class="question" :style="{ '--order': i }">
        <h2>
          <i class="mark" :class="{ wrong: !question.passed }" role="img" :aria-label="question.passed ? '正解' : '不正解'"></i>
          {{ question.title }}
          <span v-if="question.ai !== undefined">AIらしさ {{ question.ai }}%</span>
        </h2>
        <div v-for="ruler in question.rulers" :key="ruler.label" class="ruler" :style="ruler.style">
          <p>{{ ruler.label }}</p>
          <div class="bar"><div class="pin"><b>{{ ruler.text }}</b></div></div>
          <div class="ticks">
            <span v-for="tick in ruler.ticks" :key="tick">{{ tick }}</span>
          </div>
        </div>
        <p v-if="!question.rulers.length">操作が短く、測れませんでした</p>
      </div>
    </section>
    <button @click="router.push('/')">もう一度遊ぶ</button>
  </main>
</template>

<style scoped>
main {
  --muted: color-mix(in srgb, var(--ink) 68%, var(--paper));
  text-align: center;
}

section {
  text-align: left;
  word-break: auto-phrase;
}

h1, h2, p {
  margin: 0;
}

.head {
  display: grid;
  grid-template-columns: 2fr 3fr;
}

.head > div + div {
  padding-left: clamp(18px, 6vw, 40px);
  border-left: 2px solid var(--tint);
}

.head h2 {
  font-size: 14px;
  color: var(--muted);
}

.figure {
  font-size: clamp(44px, 12vw, 60px);
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: -.04em;
}

.figure small {
  margin-left: .2em;
  font-size: .45em;
  letter-spacing: 0;
}

.count {
  counter-reset: count var(--count);
}

.count::before {
  content: counter(count);
}

.head h1, .marks {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 1.5em;
  font-size: clamp(16px, 4.6vw, 20px);
}

.mark {
  flex: none;
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  border: 3px solid var(--success);
  border-radius: 50%;
}

.mark.wrong {
  --line: transparent 42%, var(--error) 42% 58%, transparent 58%;
  border: 0;
  border-radius: 0;
  background: linear-gradient(45deg, var(--line)), linear-gradient(-45deg, var(--line));
}

.question {
  margin-top: 30px;
}

.question h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: clamp(15px, 4vw, 17px);
}

.question h2 span {
  margin-left: auto;
  font-size: 13px;
  white-space: nowrap;
  color: var(--muted);
}

.question p {
  margin-top: 8px;
  font-size: 13px;
  color: var(--muted);
}

.ruler + .ruler {
  margin-top: 18px;
}

.bar {
  position: relative;
  height: 14px;
  margin-top: 32px;
  border-radius: 7px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--success) 62%, var(--paper)) var(--human),
    #e6e7ec calc((var(--human) + var(--ai)) / 2),
    color-mix(in srgb, var(--error) 58%, var(--paper)) var(--ai)
  );
}

.pin {
  position: absolute;
  top: -4px;
  left: var(--at);
  width: 22px;
  height: 22px;
  margin-left: -11px;
  border-radius: 50%;
  background: var(--ink);
  box-shadow: 0 0 0 4px var(--paper);
}

.pin b {
  position: absolute;
  bottom: 26px;
  left: 50%;
  translate: -50% 0;
  font-size: 15px;
  line-height: 1.2;
  white-space: nowrap;
}

.ticks {
  position: relative;
  height: 18px;
  font-size: 12px;
  color: var(--muted);
}

.ticks span {
  position: absolute;
  top: 6px;
  left: var(--human);
  translate: -50% 0;
}

.ticks span + span {
  left: var(--ai);
}

button {
  margin-top: 24px;
  color: var(--paper);
  background: var(--brand);
}

@media (prefers-reduced-motion: no-preference) {
  .count {
    animation: count .8s .3s ease-out backwards;
  }

  .pin {
    animation: slide .9s calc(.4s + var(--order) * .15s) cubic-bezier(.34, 1.56, .64, 1) backwards;
  }
}

@keyframes count {
  from { --count: 0; }
}

@keyframes slide {
  from { left: 2%; }
}
</style>

<style>
/* 数え上げるアニメーションのために、整数として登録する。 */
@property --count {
  syntax: "<integer>";
  inherits: false;
  initial-value: 0;
}
</style>
