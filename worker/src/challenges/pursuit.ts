import {
  isPursuitOver, pursuit as rule, startPursuit, stepPursuit,
  type PursuitAnswer, type PursuitData, type PursuitState, type Signal,
} from '@captchlm/shared'
import { grade } from './signals'

export interface PursuitSolution {
  data: PursuitData
  /** 出題した時刻 */
  issuedAt: number
}

// ちょうちょが飛ぶ範囲の、キャンバスの端からの距離
const margin = 110
// 網がこれより長く動かなければ、止まっていたとみなす
const stillTicks = .2 * rule.ticksPerSecond
// ずれの平均（網の半径に対する%）がこれより小さければ、位置を読み取って追っているとみなす
const closeGap = 15

function makeData(): PursuitData {
  const start = { x: 380 + Math.round(Math.random() * 200), y: 250 + Math.round(Math.random() * 140) }
  const turns: PursuitData['turns'] = []
  let { x, y } = start
  let angle = Math.random() * Math.PI * 2
  // 0.45〜1.1秒ごとに、飛ぶ向きと速さを変える。
  for (let seconds = 0; seconds * rule.ticksPerSecond < rule.limitTicks;) {
    const length = .45 + Math.random() * .65
    let vx: number, vy: number
    do {
      const speed = 150 + Math.random() * 190
      const next = angle + (Math.random() < .5 ? -1 : 1) * (.7 + Math.random() * 1.9)
      vx = Math.round(Math.cos(next) * speed)
      vy = Math.round(Math.sin(next) * speed)
      // 端に近くて向きが決まらないときは、基準の向きを少しずつ回す。
      angle += .3
    } while (Math.abs(x + vx * length - rule.width / 2) > rule.width / 2 - margin
      || Math.abs(y + vy * length - rule.height / 2) > rule.height / 2 - margin)
    turns.push({ tick: Math.round(seconds * rule.ticksPerSecond), vx, vy })
    angle = Math.atan2(vy, vx)
    x += vx * length
    y += vy * length
    seconds += length
  }
  return { start, turns }
}

// 記録どおりに網を動かしたときの動きを、1刻みずつ再現する。
function replay(
  data: PursuitData, moves: PursuitAnswer['moves'], onStep?: (state: PursuitState, net: { x: number, y: number }) => void,
) {
  const state = startPursuit(data)
  let next = 0
  let net = data.start
  while (!isPursuitOver(state)) {
    while (next < moves.length && moves[next][0] <= state.tick) {
      const [, x, y] = moves[next++]
      net = { x, y }
    }
    stepPursuit(state, data.turns, net)
    onStep?.(state, net)
  }
  return state
}

function isMoves(value: unknown): value is PursuitAnswer['moves'] {
  return Array.isArray(value) && value.length <= rule.limitTicks && value.every((move, i) =>
    Array.isArray(move) && move.length === 3 && move.every(Number.isInteger)
    && move[0] >= (i ? value[i - 1][0] : 0))
}

export const pursuit = {
  issue() {
    const data = makeData()
    return { data, solution: { data, issuedAt: Date.now() } satisfies PursuitSolution }
  },
  judge(answer: unknown, { data }: PursuitSolution) {
    if (!answer || typeof answer !== 'object' || !('moves' in answer) || !isMoves(answer.moves)) return null
    return replay(data, answer.moves).progress >= 1
  },
  measure(answer: object, { data, issuedAt }: PursuitSolution, now: number): Signal[] {
    let gaps = 0
    let stopped = 0
    let still = 0
    let last = data.start
    const end = replay(data, (answer as PursuitAnswer).moves, ({ x, y }, net) => {
      gaps += Math.hypot(net.x - x, net.y - y)
      still = net.x === last.x && net.y === last.y ? still + 1 : 0
      if (still > stillTicks) stopped++
      last = net
    })

    // 実際に遊べば、ゲームの中で過ぎた時間より早く回答することはできない。早ければ、API を直接呼んでいる。
    const total = now - issuedAt
    if (total < end.tick / rule.ticksPerSecond * 1000) return [{ name: 'totalTooShort', value: total, ai: 100 }]

    // 人は先を読んだり遅れたりするので、ちょうちょの真上には居続けられない。
    const gap = Math.round(gaps / end.tick / rule.net * 100)
    if (gap < closeGap) return [{ name: 'netTooClose', value: gap, ai: 100 }]

    const percent = Math.round(stopped / end.tick * 100)
    return [{ name: 'netStopped', value: percent, ai: grade('netStopped', percent) }]
  },
}
