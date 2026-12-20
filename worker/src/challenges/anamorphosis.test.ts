import { describe, expect, it } from 'vitest'
import { rotation } from '@captchlm/shared'
import { anamorphosis } from './anamorphosis'

declare const PHOTO_RGB: string[]

describe('anamorphosis', () => {
  const solution = { x: 12, y: -15 }

  it.each(PHOTO_RGB.map((_, i) => i))('画像%dは正解角度で円内の各画素に1点ずつ戻る', photo => {
    const { data, solution } = anamorphosis.issue(photo)
    expect(data.colors).toHaveLength(data.points.length)
    const pixels = new Set<number>()
    const project = rotation(solution)
    for (const point of data.points) {
      const [x, y] = project(point)
      const col = Math.floor((x + 1000) * 112 / 2000)
      const row = Math.floor((y + 1000) * 112 / 2000)
      pixels.add(row * 112 + col)
    }
    const expected = new Set<number>()
    for (let i = 0; i < 112 ** 2; i++) {
      if (Math.hypot(i % 112 - 55.5, Math.floor(i / 112) - 55.5) <= 56) expected.add(i)
    }
    expect(pixels).toEqual(expected)
    expect(data.points).toHaveLength(expected.size)
    expect(data.points.every(p => Math.hypot(...p) <= 1001)).toBe(true)
  })

  it('最初の向きは正解から30度以上離れ、どちらも±45度に収まる', () => {
    for (let i = 0; i < 200; i++) {
      const { data: { start }, solution } = anamorphosis.issue()
      expect(Math.hypot(start.x - solution.x, start.y - solution.y)).toBeGreaterThanOrEqual(30)
      for (const angle of [start.x, start.y, solution.x, solution.y]) {
        expect(Math.abs(angle)).toBeLessThanOrEqual(45)
      }
    }
  })

  it.each(['x', 'y'] as const)('%s軸の誤差は±3度まで許容する', axis => {
    for (const sign of [-1, 1]) {
      const offset = (delta: number) => ({ ...solution, [axis]: solution[axis] + sign * delta })
      expect(anamorphosis.judge(offset(3), solution)).toBe(true)
      expect(anamorphosis.judge(offset(3.01), solution)).toBe(false)
    }
  })

  it('欠損、範囲外、数値以外の入力は誤答と区別する', () => {
    for (const x of [undefined, null, '12', NaN, Infinity, -91, 91]) {
      expect(anamorphosis.judge({ ...solution, x }, solution)).toBeNull()
    }
    expect(anamorphosis.judge({ choice: 1 }, solution)).toBeNull()
  })
})

describe('anamorphosis.measure', () => {
  it('絵の動きの細かさと、ドラッグの間を測る', () => {
    expect(anamorphosis.measure({ moves: 60, degrees: 90, pauses: [400, 9000, 600] })).toEqual([
      { name: 'dragStep', value: 1.5, ai: 0 },
      { name: 'dragPause', value: 600, ai: 0 },
    ])
    expect(anamorphosis.measure({ moves: 3, degrees: 60, pauses: [5000, 7000] })).toEqual([
      { name: 'dragStep', value: 20, ai: 100 },
      { name: 'dragPause', value: 6000, ai: 100 },
    ])
  })

  it('1回のドラッグで合わせたときは、間を測らない', () => {
    expect(anamorphosis.measure({ moves: 60, degrees: 90, pauses: [] })).toHaveLength(1)
  })

  it.each([
    [{}],
    [{ moves: 0, degrees: 0, pauses: [] }],
    [{ moves: 1, degrees: -1, pauses: [] }],
    [{ moves: 1, degrees: 1, pauses: ['1'] }],
  ])('%j なら不正な入力として null', answer => {
    expect(anamorphosis.measure(answer)).toBeNull()
  })
})
