import { dotPosition, dots as rule, shapes, type DotsData, type ShapeName, type Signal } from '@captchlm/shared'
import { grade } from './signals'

export interface DotsSolution {
  shape: ShapeName
  /** 960×640 のキャンバス上の、形の輪郭 */
  outline: [x: number, y: number][]
  /** 出題した時刻 */
  issuedAt: number
}

const names = Object.keys(shapes) as ShapeName[]
// 出題からこれより早く（ミリ秒）、問題を見て答えることはできない。
const shortest = 500

function isInside(outline: DotsSolution['outline'], x: number, y: number) {
  let inside = false
  let [bx, by] = outline[outline.length - 1]
  for (const [ax, ay] of outline) {
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside
    bx = ax
    by = ay
  }
  return inside
}

// 点の候補ごとに、形の中なら1、外なら0を並べ、base64 にする。
// 位置は寿命の真ん中のものなので、中と外を真逆に流しても、点の密度はいつもどこも同じになる。
function makeReversed(outline: DotsSolution['outline']) {
  const left = Math.min(...outline.map(([x]) => x))
  const right = Math.max(...outline.map(([x]) => x))
  const bytes = new Uint8Array(rule.count / 8)
  for (let i = 0; i < rule.count; i++) {
    const { x, y } = dotPosition(i)
    if (x > left && x < right && isInside(outline, x, y)) bytes[i >> 3] |= 1 << (i & 7)
  }
  return btoa(String.fromCharCode(...bytes))
}

export const dots = {
  issue() {
    const shape = names[Math.floor(Math.random() * names.length)]
    const size = 190 + Math.random() * 30
    const x = rule.width / 2 + (Math.random() - .5) * 320
    const y = rule.height / 2 + (Math.random() - .5) * 70
    const outline = shapes[shape].map(([dx, dy]): [number, number] =>
      [Math.round(x + dx * size), Math.round(y + dy * size)])
    const data: DotsData = { flow: Math.random() * Math.PI * 2, reversed: makeReversed(outline) }
    return { data, solution: { shape, outline, issuedAt: Date.now() } satisfies DotsSolution }
  },
  judge(answer: unknown, { shape }: DotsSolution) {
    if (!answer || typeof answer !== 'object' || !('shape' in answer)) return null
    return names.includes(answer.shape as ShapeName) ? answer.shape === shape : null
  },
  reveal({ outline }: DotsSolution) {
    return { outline }
  },
  // 動いて見える人には、形がすぐにわかる。
  measure(_: object, { issuedAt }: DotsSolution, now: number): Signal[] {
    const total = now - issuedAt
    if (total < shortest) return [{ name: 'totalTooShort', value: total, ai: 100 }]
    return [{ name: 'shapeDelay', value: total, ai: grade('shapeDelay', total) }]
  },
}
