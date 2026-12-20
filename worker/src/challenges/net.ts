import type { NetAnswer, NetData, Signal } from '@captchlm/shared'
import {
  directions, foldNet, identity, multiply, normal, transform, turnMatrix, viewMatrix,
  type Direction, type Face, type Matrix, type Placed, type Turn,
} from './netGeometry'
import { grade } from './signals'

const turnCount = 6
// 各場面の長さ（ms）
const time = { star: 1100, fold: 1500, turn: 650, rest: 250 }
const period = time.turn + time.rest
// 上を向く少し前に押しても通す。そのぶん締め切りも早め、隣の回と受付時間が重ならないようにする。
const lead = 100
const framesPerSecond = 60

const top = '0,-1,0'
const visible = ['0,0,1', '1,0,0', top]
const allTurns: Turn[] = (['x', 'y', 'z'] as const).flatMap(axis => [-90, 90].map(angle => ({ axis, angle })))

// 各回転のあとに★が上に来るかどうか。上に来るのは1〜3回で、続けては来ない。
const patterns = Array.from({ length: 2 ** turnCount }, (_, bits) =>
  Array.from({ length: turnCount }, (_, i) => Boolean(bits >> i & 1))
).filter(tops => {
  const total = tops.filter(Boolean).length
  return total >= 1 && total <= 3 && !tops.some((isTop, i) => isTop && tops[i + 1])
})

export function turnStart(index: number) {
  return time.star + time.fold + time.rest + index * period
}

function pick<T>(list: T[]) {
  return list[Math.floor(Math.random() * list.length)]
}

function sideOf(matrix: Matrix) {
  return normal(matrix).map(value => Math.round(value) || 0).join()
}

// マスをランダムにつなぎ、折ると6面がそろう形だけを使う。
function makeFaces() {
  while (true) {
    const faces: Face[] = [{}]
    const cells = [{ x: 0, y: 0 }]
    while (faces.length < 6) {
      const parent = Math.floor(Math.random() * faces.length)
      const direction = pick(Object.keys(directions) as Direction[])
      const x = cells[parent].x + directions[direction].dx
      const y = cells[parent].y + directions[direction].dy
      if (cells.some(cell => cell.x === x && cell.y === y)) continue
      faces.push({ joint: { parent, direction } })
      cells.push({ x, y })
    }
    const rows = cells.map(cell => cell.y)
    if (Math.max(...rows) - Math.min(...rows) > 2) continue
    if (new Set(foldNet(faces, 1).map(face => sideOf(face.matrix))).size === 6) return faces
  }
}

// ★の面が折り終わるまでずっと見えていて最初は上に来ず、折る途中で canvas からはみ出さないものを選ぶ。
function makeStart() {
  while (true) {
    const faces = makeFaces()
    const star = Math.floor(Math.random() * faces.length)
    const pose = foldNet(faces, 1)[star].matrix
    if (sideOf(pose) === top) continue
    const center = netCenter(faces)
    let ok = true
    for (let step = 0; ok && step <= 20; step++) {
      const fold = step / 20
      const placed = placeNet(faces, center, fold)
      ok = normal(placed[star].matrix)[2] > .08
        && placed.every(face => project(face, square, fold).every(([x, y]) =>
          x > margin && x < width - margin && y > margin && y < height - margin))
    }
    if (ok) return { faces, star, pose }
  }
}

export function makeProblem() {
  const tops = pick(patterns)
  const { faces, star, pose: start } = makeStart()
  while (true) {
    const turns: Turn[] = []
    let pose = start
    for (const isTop of tops) {
      const options = allTurns.filter(turn => {
        const side = sideOf(multiply(turnMatrix(turn), pose))
        // ★が見えない面に続けて2回は入らないようにする。
        return (side === top) === isTop && (visible.includes(side) || visible.includes(sideOf(pose)))
      })
      if (!options.length) break
      const turn = pick(options)
      turns.push(turn)
      pose = multiply(turnMatrix(turn), pose)
    }
    if (turns.length === turnCount) return { faces, star, turns, tops }
  }
}

const width = 960
const height = 640
const margin = 15
const cell = 150
const eye = 14
const light = [-.25, -.65, .72]
const square = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]
const starShape = Array.from({ length: 10 }, (_, i) => {
  const radius = i % 2 ? .13 : .31
  return [radius * Math.sin(i * Math.PI / 5), -radius * Math.cos(i * Math.PI / 5)]
})

function place(rotation: Matrix, { center, matrix }: Placed): Placed {
  return { center: transform(rotation, center), matrix: multiply(rotation, matrix) }
}

function netCenter(faces: Face[]) {
  return [0, 1].map(axis => {
    const values = foldNet(faces, 0).map(face => face.center[axis])
    return (Math.min(...values) + Math.max(...values)) / 2
  })
}

// 折っている途中の面を、展開図の中央が canvas の中央に来るように置く。
function placeNet(faces: Face[], [centerX, centerY]: number[], fold: number) {
  const view = viewMatrix(fold)
  return foldNet(faces, fold).map(({ center: [x, y, z], matrix }) =>
    place(view, { center: [x - centerX * (1 - fold), y - centerY * (1 - fold), z], matrix }))
}

// 面の上の図形を、canvas 上の座標にする。
function project({ center, matrix }: Placed, shape: number[][], fold: number) {
  return shape.map(([u, v]) => {
    const [x, y, z] = transform(matrix, [u, v, 0]).map((value, i) => value + center[i])
    const zoom = cell * (1 + .55 * fold) * eye / (eye - z)
    return [Math.round(width / 2 + x * zoom), Math.round(height / 2 + y * zoom)]
  })
}

function facesViewer({ center, matrix }: Placed) {
  const [x, y, z] = normal(matrix)
  return x * center[0] + y * center[1] + z * (center[2] - eye) < 0
}

function drawFace(face: Placed, fold: number) {
  const points = project(face, square, fold)
  // どの面かを頂点の順番から読み取れないように、いちばん上の頂点から始める。
  const first = points.reduce((best, [x, y], i) =>
    y < points[best][1] || (y === points[best][1] && x < points[best][0]) ? i : best, 0)
  const direction = normal(face.matrix)
  const brightness = direction[2] > 0 ? Math.max(0, direction.reduce((sum, value, i) => sum + value * light[i], 0)) : 0
  return [Math.round(44 - 38 * brightness), ...points.slice(first).concat(points.slice(0, first)).flat()]
}

// 奥の面から順に並べる。
function drawFrame(faces: Placed[], fold: number) {
  return faces.sort((a, b) => a.center[2] - b.center[2]).map(face => drawFace(face, fold))
}

function progress(now: number, from: number, length: number) {
  const t = Math.max(0, Math.min(1, (now - from) / length))
  return t < .5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
}

export function render({ faces, star, turns }: Omit<ReturnType<typeof makeProblem>, 'tops'>) {
  const center = netCenter(faces)
  const cube = foldNet(faces, 1)
  const view = viewMatrix(1)

  // 止まった立方体はどの向きでも同じ形なので、毎回同じ立方体から回し始め、前の回転との対応を残さない。
  const drawCube = (spin: Matrix) => {
    const rotation = multiply(view, spin)
    return drawFrame(cube.map(face => place(rotation, face)).filter(facesViewer), 1)
  }
  // 動いていない間は同じフレームを使い回す。
  const flat = placeNet(faces, center, 0)
  const flatFrame = drawFrame([...flat], 0)
  const stillFrame = drawCube(identity)

  function frameAt(now: number) {
    const fold = progress(now, time.star, time.fold)
    if (fold === 0) return flatFrame
    if (fold < 1) return drawFrame(placeNet(faces, center, fold), fold)
    const index = Math.floor((now - turnStart(0)) / period)
    const turn = turns[index]
    const turned = progress(now, turnStart(index), time.turn)
    if (!turn || turned === 1) return stillFrame
    return drawCube(turnMatrix({ axis: turn.axis, angle: turn.angle * turned }))
  }

  // 最後の回転で★が上に来てもタップできるように、次の回転があれば半分進む時刻まで続ける。
  const durationMs = turnStart(turnCount) + time.turn / 2
  const last = Math.ceil(durationMs / 1000 * framesPerSecond)
  const frames = Array.from({ length: last + 1 }, (_, i) => frameAt(durationMs * i / last))

  const spin = turns.reduce((pose, turn) => multiply(turnMatrix(turn), pose), identity)
  const end = place(multiply(view, spin), cube[star])
  const data: NetData = { frames, durationMs, star: project(flat[star], starShape, 0).flat(), starMs: time.star }
  return { data, endStar: facesViewer(end) ? project(end, starShape, 1).flat() : undefined }
}

export interface NetSolution {
  tops: boolean[]
  /** 再生が終わったときの★の形。見えない面にあるときはない。 */
  endStar?: number[]
}

export const net = {
  issue() {
    const problem = makeProblem()
    const { data, endStar } = render(problem)
    return { data, solution: { tops: problem.tops, endStar } satisfies NetSolution }
  },
  // ★が上に来るたびに1回ずつ押し、それ以外で押していなければ正解。転がり始める前のタップは数えない。
  judge(answer: unknown, { tops }: NetSolution) {
    if (!answer || typeof answer !== 'object' || !('taps' in answer)) return null
    const { taps } = answer
    if (!Array.isArray(taps) || !taps.every(Number.isFinite)) return null
    const counts = tops.map(() => 0)
    for (const tap of taps) {
      if (tap < turnStart(0)) continue
      // 回転が半分進むと、上の面が入れ替わる。
      const index = Math.floor((tap - turnStart(0) - time.turn / 2 + lead) / period)
      if (index < 0 || index >= counts.length) return false
      counts[index]++
    }
    return counts.every((count, i) => count === Number(tops[i]))
  },
  reveal({ endStar }: NetSolution) {
    return { endStar }
  },
  // ★が上に来るたびに、次に上に来るまでの最初のタップが、どれだけ遅れたかを測る。
  measure(answer: object, { tops }: NetSolution): Signal[] {
    const { taps } = answer as NetAnswer
    const times = tops.flatMap((isTop, i) => isTop ? [turnStart(i) + time.turn / 2] : [])
    const delays = times.map((from, i) => {
      const tap = taps.find(tap => tap >= from - lead && tap < (times[i + 1] ?? Infinity) - lead)
      return tap === undefined ? null : tap - from
    })
    const tapped = delays.filter(delay => delay !== null)
    const missed = delays.length - tapped.length
    // 人間なら、毎回の遅れが数ミリ秒までそろうことはほとんどない。
    const spread = Math.max(...tapped) - Math.min(...tapped)
    if (tapped.length > 1 && spread < 3) return [{ name: 'tapSpread', value: spread, ai: 100 }]

    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
    const ai = Math.round((sum(tapped.map(delay => grade('tapDelay', delay))) + missed * 100) / delays.length)
    if (missed) return [{ name: 'tapMissed', value: missed, ai }]
    return [{ name: 'tapDelay', value: Math.round(sum(tapped) / tapped.length), ai }]
  },
}
