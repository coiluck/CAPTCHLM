import type { PursuitData } from './contract'

// ちょうちょの動き。画面での表示と、Worker での再現の両方で使うので、決まった刻みで同じ結果になるようにする。
export const pursuit = {
  width: 960,
  height: 640,
  ticksPerSecond: 120,
  /** 制限時間 */
  limitTicks: 12 * 120,
  /** 網の半径 */
  net: 100,
}

// つかまえるまでに、網の中に入れておく秒数
const needSeconds = 5
// 網の外にいるときにゲージが減る速さ（たまる速さとの比）
const loseRate = .4

export interface PursuitState {
  tick: number
  /** ちょうちょの位置 */
  x: number
  y: number
  vx: number
  vy: number
  /** 網の中にいるか */
  inside: boolean
  /** 1になったらつかまえられる */
  progress: number
}

export function startPursuit({ start }: PursuitData): PursuitState {
  return { tick: 0, ...start, vx: 0, vy: 0, inside: true, progress: 0 }
}

/** 1刻み進める。net は網の中心。 */
export function stepPursuit(state: PursuitState, turns: PursuitData['turns'], net: { x: number, y: number }) {
  const seconds = 1 / pursuit.ticksPerSecond
  const { vx, vy } = turns.findLast(turn => turn.tick <= state.tick)!
  state.vx += (vx - state.vx) * seconds * 9
  state.vy += (vy - state.vy) * seconds * 9
  state.x += state.vx * seconds
  state.y += state.vy * seconds
  state.inside = (net.x - state.x) ** 2 + (net.y - state.y) ** 2 <= pursuit.net ** 2
  state.progress = Math.max(0, state.progress + (state.inside ? seconds : -seconds * loseRate) / needSeconds)
  state.tick++
}

export function isPursuitOver(state: PursuitState) {
  return state.progress >= 1 || state.tick >= pursuit.limitTicks
}
