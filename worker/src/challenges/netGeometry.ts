import type { Point } from '@captchlm/shared'

// 座標は CSS と同じで、x が右、y が下、z が手前。1マスの長さを1とする。

export type Matrix = [Point, Point, Point]
export type Turn = { axis: 'x' | 'y' | 'z', angle: number }
export type Direction = 'up' | 'down' | 'left' | 'right'
/** 展開図の1マス。先頭のマス以外は、それより前にある parent 番のマスの direction 側につながる。 */
export type Face = { joint?: { parent: number, direction: Direction } }
export type Placed = { center: Point, matrix: Matrix }

/** 隣のマスの位置と、折るときの回転 */
export const directions: Record<Direction, { dx: number, dy: number, fold: Turn }> = {
  right: { dx: 1, dy: 0, fold: { axis: 'y', angle: 90 } },
  left: { dx: -1, dy: 0, fold: { axis: 'y', angle: -90 } },
  down: { dx: 0, dy: 1, fold: { axis: 'x', angle: -90 } },
  up: { dx: 0, dy: -1, fold: { axis: 'x', angle: 90 } },
}

export const identity: Matrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

export function turnMatrix({ axis, angle }: Turn): Matrix {
  const s = Math.sin(angle * Math.PI / 180)
  const c = Math.cos(angle * Math.PI / 180)
  if (axis === 'x') return [[1, 0, 0], [0, c, -s], [0, s, c]]
  if (axis === 'y') return [[c, 0, s], [0, 1, 0], [-s, 0, c]]
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]]
}

export function transform([a, b, c]: Matrix, [x, y, z]: Point): Point {
  return [
    a[0] * x + a[1] * y + a[2] * z,
    b[0] * x + b[1] * y + b[2] * z,
    c[0] * x + c[1] * y + c[2] * z,
  ]
}

export function multiply(a: Matrix, b: Matrix): Matrix {
  const [x, y, z] = [0, 1, 2].map(i => transform(a, [b[0][i], b[1][i], b[2][i]]))
  return [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]
}

/** 面が向いている方向 */
export function normal(matrix: Matrix): Point {
  return [matrix[0][2], matrix[1][2], matrix[2][2]]
}

/** 展開図を fold（0〜1）だけ折ったときの、各マスの中心と向き。折りきると原点を中心とする立方体になる。 */
export function foldNet(faces: Face[], fold: number) {
  const placed: Placed[] = []
  for (const { joint } of faces) {
    if (!joint) {
      placed.push({ center: [0, 0, fold / 2], matrix: identity })
      continue
    }
    const parent = placed[joint.parent]
    const { dx, dy, fold: { axis, angle } } = directions[joint.direction]
    const matrix = multiply(parent.matrix, turnMatrix({ axis, angle: angle * fold }))
    const toEdge = transform(parent.matrix, [dx / 2, dy / 2, 0])
    const fromEdge = transform(matrix, [dx / 2, dy / 2, 0])
    const [x, y, z] = parent.center.map((value, i) => value + toEdge[i] + fromEdge[i])
    placed.push({ center: [x, y, z], matrix })
  }
  return placed
}

/** 折るにつれて、正面から見た向きを、手前・右・上の3面が見える向きへ変える。 */
export function viewMatrix(fold: number) {
  return multiply(turnMatrix({ axis: 'x', angle: -28 * fold }), turnMatrix({ axis: 'y', angle: -38 * fold }))
}
