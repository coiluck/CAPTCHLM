import {
  fishing as rule, isFishingOver, startFishing, stepFishing,
  type FishingAnswer, type FishingData, type FishingState, type Signal,
} from '@captchlm/shared'
import { grade } from './signals'

type Pulls = FishingData['pulls']

export interface FishingSolution {
  pulls: Pulls
  /** 出題した時刻 */
  issuedAt: number
}

// 押さなかった回の、押すまでの時間とみなす長さ（ミリ秒）
const missedMs = 1500

function makePulls(): Pulls {
  const pulls: Pulls = []
  let direction = Math.random() < .5 ? -1 : 1
  // 始めの0.7秒は引かない。その後は0.8〜1.6秒ごとに、向きと強さを変える。
  for (let seconds = .7; seconds * rule.ticksPerSecond < rule.limitTicks; seconds += .8 + Math.random() * .8) {
    pulls.push({
      tick: Math.round(seconds * rule.ticksPerSecond),
      force: direction * Math.round(22 + Math.random() * 14),
    })
    if (Math.random() < .65) direction *= -1
  }
  return pulls
}

// 記録どおりにボタンを押したときの動きを、1刻みずつ再現する。
export function replay(
  pulls: Pulls, presses: FishingAnswer['presses'], onStep?: (state: FishingState, direction: number) => void,
) {
  const state = startFishing()
  let next = 0
  let direction = 0
  while (!isFishingOver(state)) {
    while (next < presses.length && presses[next][0] <= state.tick) direction = presses[next++][1]
    stepFishing(state, pulls, direction)
    onStep?.(state, direction)
  }
  return state
}

function isPresses(value: unknown): value is FishingAnswer['presses'] {
  return Array.isArray(value) && value.length <= rule.limitTicks && value.every((press, i) =>
    Array.isArray(press) && press.length === 2 && Number.isInteger(press[0])
    && press[0] >= (i ? value[i - 1][0] : 0) && [-1, 0, 1].includes(press[1]))
}

export const fishing = {
  issue() {
    while (true) {
      const pulls = makePulls()
      // 何もしなくても半分以上上がる動きは、ほとんど操作しなくても釣れるので使わない。
      let best = 0
      replay(pulls, [], state => best = Math.max(best, state.progress))
      if (best < .5) {
        return { data: { pulls } satisfies FishingData, solution: { pulls, issuedAt: Date.now() } satisfies FishingSolution }
      }
    }
  },
  judge(answer: unknown, { pulls }: FishingSolution) {
    if (!answer || typeof answer !== 'object' || !('presses' in answer) || !isPresses(answer.presses)) return null
    return replay(pulls, answer.presses).progress >= 1
  },
  // 浮きが中央から外側へ引かれ始めてから、反対のボタンを押すまでの時間を測る。
  // 中央へ戻る向きに引かれているあいだは、押さなくてよいので数えない。
  measure(answer: object, { pulls, issuedAt }: FishingSolution, now: number): Signal[] {
    const delays: number[] = []
    let current: { direction: number, tick: number, left: boolean } | undefined
    let measured = 0
    const close = () => {
      // 範囲から出ても押さなかった回は、長く遅れたとみなす。
      if (current?.left) delays.push(missedMs)
      current = undefined
    }
    const end = replay(pulls, (answer as FishingAnswer).presses, ({ force, position, tick }, pressed) => {
      const direction = Math.sign(force)
      const outward = (position - 50) * direction
      if (current && current.direction !== direction) close()
      if (measured !== direction) measured = 0
      if (!current && !measured && outward > 0) current = { direction, tick, left: false }
      if (!current) return
      if (pressed === -direction) {
        delays.push((tick - current.tick) / rule.ticksPerSecond * 1000)
        // 同じ向きに引かれているあいだは、もう測らない。
        measured = direction
        current = undefined
      } else if (outward > rule.zone) {
        current.left = true
      }
    })
    close()

    // 実際に遊べば、ゲームの中で過ぎた時間より早く回答することはできない。早ければ、API を直接呼んでいる。
    const total = now - issuedAt
    if (total < end.tick / rule.ticksPerSecond * 1000) return [{ name: 'totalTooShort', value: total, ai: 100 }]

    if (!delays.length) return []
    const delay = Math.round(delays.reduce((sum, value) => sum + value, 0) / delays.length)
    return [{ name: 'reelDelay', value: delay, ai: grade('reelDelay', delay) }]
  },
}
