import { rotation, type AnamorphosisAngles, type AnamorphosisData, type Point, type Signal } from '@captchlm/shared'
import { grade, isAmount, median } from './signals'

declare const PHOTO_RGB: string[]

function randomAngles(): AnamorphosisAngles {
  const angle = () => Math.random() * 90 - 45
  return { x: angle(), y: angle() }
}

function issue(photo = Math.floor(Math.random() * PHOTO_RGB.length)) {
  const solution = randomAngles()
  let start = randomAngles()
  while (Math.hypot(start.x - solution.x, start.y - solution.y) < 30) start = randomAngles()

  const rgb = atob(PHOTO_RGB[photo])
  const size = Math.sqrt(rgb.length / 3)
  const transform = rotation(solution, true)
  const points: Point[] = []
  const colors: number[] = []
  // 半径1000の球内で各画素に奥行きを与える。
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = ((col + .5) / size - .5) * 2000
      const y = ((row + .5) / size - .5) * 2000
      const depth = 1000 ** 2 - x ** 2 - y ** 2
      if (depth < 0) continue
      points.push(transform([x, y, (2 * Math.random() - 1) * Math.sqrt(depth)]))
      const i = (row * size + col) * 3
      colors.push(rgb.charCodeAt(i) << 16 | rgb.charCodeAt(i + 1) << 8 | rgb.charCodeAt(i + 2))
    }
  }
  shuffle(points, colors)
  const data: AnamorphosisData = { points, colors, start }
  return { data, solution }
}

// 元画像の画素順を残さない。
function shuffle(points: Point[], colors: number[]) {
  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const point = points[i]
    points[i] = points[j]
    points[j] = point
    const color = colors[i]
    colors[i] = colors[j]
    colors[j] = color
  }
  for (const point of points) {
    for (let i = 0; i < 3; i++) point[i] = Math.round(point[i])
  }
}

export const anamorphosis = {
  issue,
  judge(answer: unknown, solution: AnamorphosisAngles) {
    if (!answer || typeof answer !== 'object' || !('x' in answer && 'y' in answer)) return null
    const { x, y } = answer
    if (typeof x !== 'number' || typeof y !== 'number') return null
    if (![x, y].every(a => Number.isFinite(a) && Math.abs(a) <= 90)) return null
    return Math.abs(x - solution.x) <= 3 && Math.abs(y - solution.y) <= 3
  },
  measure(answer: object): Signal[] | null {
    if (!('moves' in answer && 'degrees' in answer && 'pauses' in answer)) return null
    const { moves, degrees, pauses } = answer
    if (!isAmount(moves) || !moves || !isAmount(degrees)) return null
    if (!Array.isArray(pauses) || !pauses.every(isAmount)) return null

    const step = Math.round(degrees / moves * 10) / 10
    const signals: Signal[] = [{ name: 'dragStep', value: step, ai: grade('dragStep', step) }]
    // 1回のドラッグで合わせたときは、間を測れない。
    if (pauses.length) {
      const pause = Math.round(median(pauses))
      signals.push({ name: 'dragPause', value: pause, ai: grade('dragPause', pause) })
    }
    return signals
  },
}
