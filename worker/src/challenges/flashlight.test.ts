import { describe, expect, it } from 'vitest'
import { flashlight, type Item } from './flashlight'

const problems = Array.from({ length: 500 }, () => flashlight.issue())

function center(cell: number) {
  return [(cell % 200 + .5) * 4, (Math.floor(cell / 200) + .5) * 4]
}

describe('flashlight.issue', () => {
  it('鍵は1つだけで、物どうしは重ならず、canvas に収まる', () => {
    for (const { solution: { items } } of problems) {
      expect(items).toHaveLength(12)
      expect(items.filter(item => item.kind === 'key')).toHaveLength(1)
      items.forEach((item, i) => {
        for (const other of items.slice(i + 1)) {
          expect(Math.hypot(item.x - other.x, item.y - other.y)).toBeGreaterThanOrEqual(114)
        }
        expect(Math.min(item.x, 800 - item.x, item.y, 640 - item.y)).toBeGreaterThanOrEqual(42)
      })
    }
  })

  it('公開データには光の半径だけが含まれる', () => {
    expect(problems[0].data).toEqual({ radius: 100 })
  })
})

describe('flashlight.act', () => {
  it('光の中のマスだけを返し、位置を変えても同じ場所のマスは変わらない', () => {
    const { solution } = problems[0]
    const spots = Array.from({ length: 17 * 14 }, (_, i) => ({ x: i % 17 * 50, y: Math.floor(i / 17) * 50 }))
    const results = spots.map(spot => flashlight.act(spot, solution, 0)!.cells)
    const all = new Set(results.flat())
    results.forEach((cells, i) => {
      const inLight = [...all].filter(cell => {
        const [x, y] = center(cell)
        return Math.hypot(x - spots[i].x, y - spots[i].y) < 100
      })
      expect(cells).toEqual(inLight.sort((a, b) => a - b))
    })
  })

  it('鍵は頭の穴が空き、柄と歯がある', () => {
    const key: Item = { kind: 'key', x: 400, y: 320, angle: 0 }
    const { cells } = flashlight.act(key, { items: [key] }, 0)!
    const has = (x: number, y: number) => cells.includes(Math.floor(y / 4) * 200 + Math.floor(x / 4))
    expect(has(378, 320)).toBe(false)
    expect(has(363, 320)).toBe(true)
    expect(has(410, 320)).toBe(true)
    expect(has(437, 332)).toBe(true)
    expect(has(437, 308)).toBe(false)
  })

  it('最初はどこでも照らせて、その後は経過時間で動ける分だけ進む', () => {
    const { items } = problems[0].solution
    expect(flashlight.act({ x: 700, y: 600 }, { items }, 0)!.light).toEqual({ x: 700, y: 600 })
    const from = { items, light: { x: 100, y: 100, at: 1000 } }
    expect(flashlight.act({ x: 500, y: 400 }, from, 1000)!.light).toEqual({ x: 100, y: 100 })
    expect(flashlight.act({ x: 500, y: 400 }, from, 1100)!.light).toEqual({ x: 220, y: 190 })
    expect(flashlight.act({ x: 500, y: 400 }, from, 2000)!.light).toEqual({ x: 500, y: 400 })
  })
})

describe('flashlight.judge', () => {
  it('鍵を押したときだけ正解', () => {
    for (const { solution } of problems) {
      for (const item of solution.items) {
        expect(flashlight.judge({ x: item.x + 30, y: item.y - 30 }, solution)).toBe(item.kind === 'key')
      }
    }
  })
})

describe('不正な入力', () => {
  it.each([
    ['null', null],
    ['文字列', 'x'],
    ['y がない', { x: 1 }],
    ['座標が文字列', { x: '1', y: 2 }],
  ])('%s なら null', (_, input) => {
    expect(flashlight.act(input, problems[0].solution, 0)).toBeNull()
    expect(flashlight.judge(input, problems[0].solution)).toBeNull()
  })
})
