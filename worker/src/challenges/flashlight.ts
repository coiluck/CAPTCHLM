import type { FlashlightAction, FlashlightData, Signal } from '@captchlm/shared'
import { grade } from './signals'

const width = 800
const height = 640
const lightRadius = 100
// マスを返す範囲の半径。通信を待つあいだに光が動いても物が遅れて現れないように、光より広くする。
const revealRadius = 200
// 光が1ミリ秒に動ける距離
const lightSpeed = 1.5
const cellSize = 4
const itemCount = 12
// 物の中心から端までの長さ
const itemRadius = 42
// 正解にする、鍵の中心からの距離。物どうしはこの2倍以上離すので、隣の物を押しても正解にはならない。
const hitRadius = 57
// 光が動いていれば約0.1秒ごとに届く操作が、これより長く途切れたら、止まっていたとみなす。
const stopMs = 700

function arc(x: number, radiusX: number, radiusY: number, from: number, to: number) {
  const steps = Math.ceil(Math.abs(to - from) / 15)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (from + (to - from) * i / steps) * Math.PI / 180
    return [x + radiusX * Math.cos(angle), radiusY * Math.sin(angle)]
  })
}

// 左の丸い部分から、右へ柄が伸びる形
function handled(x: number, radiusX: number, radiusY: number, half: number, edge: number[][] = []) {
  const joint = Math.asin(half / radiusY) * 180 / Math.PI
  return [...arc(x, radiusX, radiusY, joint, 360 - joint), [itemRadius, -half], ...edge, [itemRadius, half]]
}

// それぞれの形は輪郭の一覧。輪郭が重なったところは穴になる。
const teeth = [[42, 17], [33, 17], [33, 5], [27, 5], [27, 14], [18, 14], [18, 5]]
const shapes = {
  key: [handled(-22, 20, 20, 5, teeth).slice(0, -1), arc(-22, 9, 9, 0, 345)],
  magnifier: [handled(-17, 25, 25, 5), arc(-17, 17, 17, 0, 345)],
  spoon: [handled(-21, 21, 15, 4)],
  moon: [[...arc(0, 38, 38, 50, 310), ...arc(18, 29.8, 29.8, 282, 78)]],
  star: [Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 ? 18 : itemRadius
    return [radius * Math.sin(i * Math.PI / 5), -radius * Math.cos(i * Math.PI / 5)]
  })],
  heart: [Array.from({ length: 48 }, (_, i) => {
    const t = i * Math.PI / 24
    return [
      36 * Math.sin(t) ** 3,
      -2.25 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
    ]
  })],
}

type Kind = keyof typeof shapes
const decoys = (Object.keys(shapes) as Kind[]).filter(kind => kind !== 'key')

export interface Item {
  kind: Kind
  x: number
  y: number
  /** ラジアン */
  angle: number
}

export interface FlashlightSolution {
  items: Item[]
  /** 光が当たった位置と時刻の記録 */
  log: (FlashlightAction & { at: number })[]
}

// 点が物の上にあるか。輪郭を横切る回数が奇数なら内側なので、重なった輪郭は穴になる。
function covers({ kind, x, y, angle }: Item, pointX: number, pointY: number) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const u = (pointX - x) * cos + (pointY - y) * sin
  const v = (pointY - y) * cos - (pointX - x) * sin
  let inside = false
  for (const points of shapes[kind]) {
    points.forEach(([x1, y1], i) => {
      const [x2, y2] = points[(i + 1) % points.length]
      if (y1 > v !== y2 > v && u < x1 + (x2 - x1) * (v - y1) / (y2 - y1)) inside = !inside
    })
  }
  return inside
}

// 光の周りで物があるマス。物の形や種類を別の形で渡さないように、マスの番号だけを返す。
function nearbyCells(light: FlashlightAction, items: Item[]) {
  const near = items.filter(item => Math.hypot(item.x - light.x, item.y - light.y) < revealRadius + itemRadius)
  // 光の周りだけを調べる。
  const range = (center: number, size: number) => [
    Math.max(0, Math.floor((center - revealRadius) / cellSize)),
    Math.min(size, Math.ceil((center + revealRadius) / cellSize)),
  ]
  const [left, right] = range(light.x, width / cellSize)
  const [top, bottom] = range(light.y, height / cellSize)
  const cells: number[] = []
  for (let row = top; row < bottom; row++) {
    for (let column = left; column < right; column++) {
      const x = (column + .5) * cellSize
      const y = (row + .5) * cellSize
      if (Math.hypot(x - light.x, y - light.y) < revealRadius
        && near.some(item => Math.hypot(item.x - x, item.y - y) < itemRadius + cellSize && covers(item, x, y))) {
        cells.push(row * width / cellSize + column)
      }
    }
  }
  return cells
}

function findKey(items: Item[]) {
  return items.find(item => item.kind === 'key')!
}

function readPoint(value: unknown) {
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return null
  const { x, y } = value
  return typeof x === 'number' && typeof y === 'number' ? { x, y } : null
}

export const flashlight = {
  issue() {
    const items: Item[] = []
    const keyIndex = Math.floor(Math.random() * itemCount)
    while (items.length < itemCount) {
      const x = Math.round(itemRadius + Math.random() * (width - itemRadius * 2))
      const y = Math.round(itemRadius + Math.random() * (height - itemRadius * 2))
      if (items.some(item => Math.hypot(item.x - x, item.y - y) < hitRadius * 2)) continue
      const kind = items.length === keyIndex ? 'key' : decoys[Math.floor(Math.random() * decoys.length)]
      items.push({ kind, x, y, angle: Math.random() * Math.PI * 2 })
    }
    return { data: { radius: lightRadius } satisfies FlashlightData, solution: { items, log: [] } as FlashlightSolution }
  },
  // 光を向けたい位置へ、前回からの経過時間で動ける分だけ近づける。最初はどこでも照らせる。
  act(action: unknown, { items, log }: FlashlightSolution, now: number) {
    const target = readPoint(action)
    if (!target) return null
    let light = target
    const last = log.at(-1)
    if (last) {
      const distance = Math.hypot(target.x - last.x, target.y - last.y)
      const reach = lightSpeed * (now - last.at)
      if (distance > reach) {
        light = {
          x: last.x + (target.x - last.x) * reach / distance,
          y: last.y + (target.y - last.y) * reach / distance,
        }
      }
    }
    log.push({ ...light, at: now })
    return { light, cells: nearbyCells(light, items) }
  },
  judge(answer: unknown, { items }: FlashlightSolution) {
    const point = readPoint(answer)
    const key = findKey(items)
    return point && Math.hypot(key.x - point.x, key.y - point.y) < hitRadius
  },
  measure(_: object, { items, log }: FlashlightSolution, now: number): Signal[] {
    if (!log.length) return []
    const key = findKey(items)
    // 押したときまで鍵を照らし続けていたなら、照らし始めた時点までを、探していた時間とする。
    const found = log.findLastIndex(light => Math.hypot(key.x - light.x, key.y - light.y) >= lightRadius) + 1
    const foundAt = log[found]?.at
    const searchEnd = foundAt ?? now

    const signals: Signal[] = []
    const searchMs = searchEnd - log[0].at
    // すぐに見つかったときは、動かし方を判断できない。
    if (searchMs >= 1000) {
      const times = [...log.slice(0, found).map(light => light.at), searchEnd]
      const gaps = times.slice(1).map((at, i) => at - times[i])
      const stoppedMs = gaps.filter(gap => gap > stopMs).reduce((total, gap) => total + gap, 0)
      const percent = Math.round(stoppedMs / searchMs * 100)
      signals.push({ name: 'lightStopped', value: percent, ai: grade('lightStopped', percent) })
    }
    if (foundAt !== undefined) {
      signals.push({ name: 'keyDelay', value: now - foundAt, ai: grade('keyDelay', now - foundAt) })
    }
    return signals
  },
}
