import type { Signal, WeightData } from '@captchlm/shared'
import { grade } from './signals'

const width = 960
const height = 560
const homes = [200, 480, 760].map(x => ({ x, y: 440 }))
const tray = { x: 480, y: 140 }
// 重さ（kg）と、指との距離が約37%に縮むまでの時間（ミリ秒）の範囲
const kinds = [
  { weight: 1, delay: [80, 140] },
  { weight: 4, delay: [200, 280] },
  { weight: 12, delay: [600, 700] },
]
// 引いているあいだに指がこれより動いた箱は、遅れ方を見て比べたとみなす。
const compareDistance = 40

interface Point {
  x: number
  y: number
}

interface Pull extends Point {
  box: number
  released: boolean
  /** 指の位置と時刻の記録 */
  points: (Point & { at: number })[]
}

export interface WeightSolution {
  boxes: { weight: number, delay: number }[]
  /** 箱を引いた記録。位置は、箱の今の位置。 */
  pulls: Pull[]
}

function readAction(action: unknown) {
  if (!action || typeof action !== 'object') return null
  if (!('box' in action && 'x' in action && 'y' in action && 'release' in action)) return null
  const { box, x, y, release } = action
  if (typeof box !== 'number' || !homes[box] || typeof x !== 'number' || typeof y !== 'number') return null
  if (typeof release !== 'boolean' || x < 0 || x > width || y < 0 || y > height) return null
  return { box, x, y, release }
}

export const weight = {
  issue() {
    const rest = [...kinds]
    const boxes = homes.map(() => {
      const [{ weight, delay: [from, to] }] = rest.splice(Math.floor(Math.random() * rest.length), 1)
      return { weight, delay: from + Math.random() * (to - from) }
    })
    return { data: { homes, tray } satisfies WeightData, solution: { boxes, pulls: [] } as WeightSolution }
  },
  // 箱を指のほうへ、重いほどゆっくり近づける。離した箱は、次に引くときには元の場所に戻っている。
  act(action: unknown, solution: WeightSolution, now: number) {
    const target = readAction(action)
    if (!target) return null
    const { box, x, y, release } = target
    let pull = solution.pulls.at(-1)
    if (!pull || pull.released || pull.box !== box) {
      pull = { box, ...homes[box], released: false, points: [] }
      solution.pulls.push(pull)
    }
    const last = pull.points.at(-1)
    if (last) {
      const rate = 1 - Math.exp((last.at - now) / solution.boxes[box].delay)
      pull.x += (x - pull.x) * rate
      pull.y += (y - pull.y) * rate
    }
    pull.points.push({ x, y, at: now })
    pull.released = release
    return { x: Math.round(pull.x), y: Math.round(pull.y) }
  },
  judge(answer: unknown, { boxes }: WeightSolution) {
    if (!answer || typeof answer !== 'object' || !('box' in answer)) return null
    const { box } = answer
    if (box === null) return false
    if (typeof box !== 'number' || !homes[box]) return null
    return boxes[box].weight === Math.max(...boxes.map(({ weight }) => weight))
  },
  reveal({ boxes }: WeightSolution) {
    return { weights: boxes.map(({ weight }) => weight) }
  },
  measure(_: object, { pulls }: WeightSolution): Signal[] {
    // 離したときの位置は数えない。一瞬で離したドラッグでは、箱が動くところが見えない。
    const compared = new Set(pulls
      .filter(({ points: [start, ...rest], released }) => (released ? rest.slice(0, -1) : rest)
        .some(({ x, y }) => Math.hypot(x - start.x, y - start.y) >= compareDistance))
      .map(({ box }) => box))
    const left = homes.length - compared.size
    const signals: Signal[] = [{ name: 'boxesLeft', value: left, ai: grade('boxesLeft', left) }]

    // 指が0.1秒あたりに動いた幅を、動いていたあいだで平均する。
    const steps = pulls.flatMap(({ points }) => points.slice(1).map((point, i) => ({
      distance: Math.hypot(point.x - points[i].x, point.y - points[i].y),
      ms: point.at - points[i].at,
    }))).filter(({ distance }) => distance > 5)
    if (steps.length) {
      const sum = (key: 'distance' | 'ms') => steps.reduce((total, step) => total + step[key], 0)
      const percent = Math.round(sum('distance') / Math.max(1, sum('ms')) * 100 / width * 100)
      signals.push({ name: 'pullStep', value: percent, ai: grade('pullStep', percent) })
    }
    return signals
  },
}
