import type { AnamorphosisAngles, Point } from './contract'

// X → Y の順で回転。生成時は転置行列で元の空間へ戻す。
export function rotation(angles: AnamorphosisAngles, inverse = false) {
  const radians = Math.PI / 180
  const [x, y] = [angles.x, angles.y].map(a => a * radians)
  const [sx, sy] = [x, y].map(Math.sin)
  const [cx, cy] = [x, y].map(Math.cos)
  const matrix = [
    [cy, sy * sx, sy * cx],
    [0, cx, -sx],
    [-sy, cy * sx, cy * cx],
  ]
  const [a, b, c] = inverse ? matrix.map((_, i) => matrix.map(row => row[i])) : matrix
  return ([u, v, w]: Point): Point => [
    a[0] * u + a[1] * v + a[2] * w,
    b[0] * u + b[1] * v + b[2] * w,
    c[0] * u + c[1] * v + c[2] * w,
  ]
}
