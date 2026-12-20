import { describe, expect, it } from 'vitest'
import { weight, type WeightSolution } from './weight'

const tray = { x: 480, y: 110 }

function solve(): WeightSolution {
  return { boxes: [{ weight: 4, delay: 240 }, { weight: 12, delay: 650 }, { weight: 1, delay: 100 }], pulls: [] }
}

// 指を台まで動かし、holdMs だけ待って離す。
function carry(solution: WeightSolution, box: number, holdMs: number, from = 0, end = tray) {
  for (let i = 0; i <= 4; i++) {
    weight.act({ box, x: 480, y: 440 - 82.5 * i, release: false }, solution, from + i * 100)
  }
  return weight.act({ box, ...end, release: true }, solution, from + 400 + holdMs)!
}

describe('weight', () => {
  it('重さは3つとも違い、公開データには含まれない', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 200; i++) {
      const { data, solution } = weight.issue()
      expect(solution.boxes.map(box => box.weight).sort((a, b) => a - b)).toEqual([1, 4, 12])
      expect(Object.keys(data).sort()).toEqual(['homes', 'tray'])
      seen.add(solution.boxes.findIndex(box => box.weight === 12))
    }
    expect(seen.size).toBe(3)
  })

  it('重い箱ほど遅れてついてくる', () => {
    const lags = [0, 1, 2].map(box => {
      const solution = solve()
      weight.act({ box, x: 480, y: 440, release: false }, solution, 0)
      const { y } = weight.act({ box, x: 480, y: 110, release: false }, solution, 300)!
      return y - 110
    })
    expect(lags[1]).toBeGreaterThan(lags[0] * 1.5)
    expect(lags[0]).toBeGreaterThan(lags[2] * 1.5)
  })

  it('いちばん重い箱を答えたときだけ正解で、時間切れは不正解', () => {
    expect([0, 1, 2, null].map(box => weight.judge({ box }, solve()))).toEqual([false, true, false, false])
  })

  it('離した箱は、元の場所から引き直す', () => {
    const solution = solve()
    carry(solution, 2, 1000, 0, { x: 300, y: 250 })
    expect(weight.act({ box: 2, x: 700, y: 400, release: false }, solution, 5000)).toMatchObject({ x: 760, y: 440 })
  })

  it('3つとも少しずつ引いて比べれば人間らしい', () => {
    const solution = solve()
    for (const box of [0, 1, 2]) carry(solution, box, 500, box * 2000)
    expect(weight.measure({}, solution)).toEqual([
      { name: 'boxesLeft', value: 0, ai: 0 },
      { name: 'pullStep', value: 9, ai: 0 },
    ])
  })

  it('素早く引いてすぐ戻した箱も、比べたものとして数える', () => {
    const solution = solve()
    const flick = (box: number, from: number) => {
      const home = { x: [200, 480, 760][box], y: 440 }
      weight.act({ box, ...home, release: false }, solution, from)
      weight.act({ box, x: home.x, y: 350, release: false }, solution, from + 100)
      weight.act({ box, ...home, release: true }, solution, from + 180)
    }
    for (const box of [0, 1, 2]) flick(box, box * 400)
    expect(weight.measure({}, solution)[0]).toEqual({ name: 'boxesLeft', value: 0, ai: 0 })
  })

  it('つかんだだけの箱や、一瞬で離した箱は数えない', () => {
    const solution = solve()
    weight.act({ box: 0, x: 200, y: 440, release: false }, solution, 0)
    weight.act({ box: 0, x: 205, y: 438, release: false }, solution, 500)
    weight.act({ box: 0, x: 205, y: 438, release: true }, solution, 600)
    weight.act({ box: 1, x: 480, y: 440, release: false }, solution, 1000)
    weight.act({ box: 1, x: 300, y: 250, release: true }, solution, 1020)
    expect(weight.measure({}, solution)[0]).toEqual({ name: 'boxesLeft', value: 3, ai: 100 })
  })

  it('比べずに一瞬で運べばAIらしい', () => {
    const solution = solve()
    weight.act({ box: 1, x: 480, y: 440, release: false }, solution, 0)
    weight.act({ box: 1, ...tray, release: false }, solution, 100)
    weight.act({ box: 1, ...tray, release: true }, solution, 3000)
    expect(weight.measure({}, solution)).toEqual([
      { name: 'boxesLeft', value: 2, ai: 100 },
      { name: 'pullStep', value: 34, ai: 100 },
    ])
  })

  it.each([
    ['null', null],
    ['箱の番号がない', { x: 1, y: 1, release: false }],
    ['ない箱', { box: 3, x: 1, y: 1, release: false }],
    ['キャンバスの外', { box: 0, x: -1, y: 1, release: false }],
    ['release が文字列', { box: 0, x: 1, y: 1, release: 'true' }],
  ])('操作が%s なら不正な入力として null', (_, action) => {
    expect(weight.act(action, solve(), 0)).toBeNull()
  })

  it.each([[null], [{}], [{ box: 3 }], [{ box: '1' }]])('回答が %j なら不正な入力として null', answer => {
    expect(weight.judge(answer, solve())).toBeNull()
  })
})
