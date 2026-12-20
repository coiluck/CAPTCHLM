// 動くドットの規則。点の位置は、画面での表示と、Worker で流れる向きを決めるときの両方で使う。
export const dots = {
  width: 960,
  height: 640,
  /** 画面の1px四方あたりの点の数 */
  density: .1,
  /** 点の寿命（ミリ秒） */
  life: 50,
  /** 1秒に流れる幅 */
  speed: 260,
  /** 点の候補の数。画面の点は、生まれるたびにこの中から選ぶ。 */
  count: 65536,
}

// 寿命の半分で流れる幅。この分だけ外側にも点を置き、端で点が減らないようにする。
const reach = dots.speed * dots.life / 2000

/** 点の候補が、寿命の真ん中にいる位置。番号順に、かたよりなく散らばる。 */
export function dotPosition(index: number) {
  return {
    x: index * .7548776662466927 % 1 * (dots.width + reach * 2) - reach,
    y: index * .5698402909980532 % 1 * (dots.height + reach * 2) - reach,
  }
}

type Outline = [x: number, y: number][]
export type ShapeName = 'circle' | 'triangle' | 'square' | 'star' | 'heart' | 'cross'

function ring(count: number, point: (angle: number, index: number) => Outline[number]): Outline {
  return Array.from({ length: count }, (_, i) => point(i / count * Math.PI * 2, i))
}

/** 選択肢の形の輪郭。中心を0、だいたいの半径を1とする。 */
export const shapes: Record<ShapeName, Outline> = {
  circle: ring(48, angle => [.95 * Math.sin(angle), -.95 * Math.cos(angle)]),
  triangle: ring(3, angle => [1.25 * Math.sin(angle), .2 - 1.25 * Math.cos(angle)]),
  square: [[-.85, -.85], [.85, -.85], [.85, .85], [-.85, .85]],
  star: ring(10, (angle, i) => {
    const radius = i % 2 ? .6 : 1.25
    return [radius * Math.sin(angle), -radius * Math.cos(angle)]
  }),
  heart: ring(48, angle => [
    1.1 * Math.sin(angle) ** 3,
    -(13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle)) / 15 - .08,
  ]),
  cross: [
    [-.38, -1.1], [.38, -1.1], [.38, -.38], [1.1, -.38], [1.1, .38], [.38, .38],
    [.38, 1.1], [-.38, 1.1], [-.38, .38], [-1.1, .38], [-1.1, -.38], [-.38, -.38],
  ],
}
