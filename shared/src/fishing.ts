import type { FishingData } from './contract'

// 浮きの動き。画面での表示と、Worker での再現の両方で使うので、決まった刻みで同じ結果になるようにする。
export const fishing = {
  ticksPerSecond: 120,
  /** 制限時間 */
  limitTicks: 15 * 120,
  /** 中央からこの距離までにいるあいだ、魚が上がる */
  zone: 18,
}

// 1秒あたりの、ボタンで動く速さ
const pushSpeed = 55
// 釣れるまでに、範囲内にいる必要がある秒数
const needSeconds = 5.5
// 範囲外にいるときに魚が下がる速さ（上がる速さとの比）
const loseRate = .3

export interface FishingState {
  tick: number
  /** 浮きの位置（0〜100） */
  position: number
  speed: number
  /** 魚が引く速さ。負なら左。 */
  force: number
  /** 1になったら釣れる */
  progress: number
}

export function startFishing(): FishingState {
  return { tick: 0, position: 50, speed: 0, force: 0, progress: 0 }
}

/** 1刻み進める。direction は、ボタンで動かす向き（-1: 左、0: 押していない、1: 右）。 */
export function stepFishing(state: FishingState, pulls: FishingData['pulls'], direction: number) {
  const seconds = 1 / fishing.ticksPerSecond
  state.force = pulls.findLast(pull => pull.tick <= state.tick)?.force ?? 0
  state.speed += (state.force + direction * pushSpeed - state.speed) * seconds * 9
  state.position = Math.max(3, Math.min(97, state.position + state.speed * seconds))
  const inside = Math.abs(state.position - 50) <= fishing.zone
  state.progress = Math.max(0, state.progress + (inside ? seconds : -seconds * loseRate) / needSeconds)
  state.tick++
}

export function isFishingOver(state: FishingState) {
  return state.progress >= 1 || state.tick >= fishing.limitTicks
}
