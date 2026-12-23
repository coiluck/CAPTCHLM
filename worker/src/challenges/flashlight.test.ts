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
  it('光の中心から200以内のマスだけを返し、位置を変えても同じ場所のマスは変わらない', () => {
    const { solution } = problems[0]
    const spots = Array.from({ length: 17 * 14 }, (_, i) => ({ x: i % 17 * 50, y: Math.floor(i / 17) * 50 }))
    const results = spots.map(spot => flashlight.act(spot, { ...solution, log: [] }, 0)!.cells)
    const all = new Set(results.flat())
    results.forEach((cells, i) => {
      const nearby = [...all].filter(cell => {
        const [x, y] = center(cell)
        return Math.hypot(x - spots[i].x, y - spots[i].y) < 200
      })
      expect(cells).toEqual(nearby.sort((a, b) => a - b))
    })
  })

  it('鍵は頭の穴が空き、柄と歯がある', () => {
    const key: Item = { kind: 'key', x: 400, y: 320, angle: 0 }
    const { cells } = flashlight.act(key, { items: [key], log: [] }, 0)!
    const has = (x: number, y: number) => cells.includes(Math.floor(y / 4) * 200 + Math.floor(x / 4))
    expect(has(378, 320)).toBe(false)
    expect(has(363, 320)).toBe(true)
    expect(has(410, 320)).toBe(true)
    expect(has(437, 332)).toBe(true)
    expect(has(437, 308)).toBe(false)
  })

  it('最初はどこでも照らせて、その後は経過時間で動ける分だけ進む', () => {
    const { items } = problems[0].solution
    expect(flashlight.act({ x: 700, y: 600 }, { items, log: [] }, 0)!.light).toEqual({ x: 700, y: 600 })
    const from = () => ({ items, log: [{ x: 100, y: 100, at: 1000 }] })
    expect(flashlight.act({ x: 500, y: 400 }, from(), 1000)!.light).toEqual({ x: 100, y: 100 })
    expect(flashlight.act({ x: 500, y: 400 }, from(), 1100)!.light).toEqual({ x: 220, y: 190 })
    expect(flashlight.act({ x: 500, y: 400 }, from(), 2000)!.light).toEqual({ x: 500, y: 400 })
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

describe('flashlight.measure', () => {
  const items: Item[] = [{ kind: 'key', x: 700, y: 500, angle: 0 }]
  const away = (at: number) => ({ x: 100, y: 100, at })
  const onKey = (at: number) => ({ x: 690, y: 490, at })

  it('動き続けて見つけ、すぐに押せば人間らしい', () => {
    const log = [...Array.from({ length: 30 }, (_, i) => away(i * 110)), onKey(3300), onKey(3400)]
    expect(flashlight.measure({}, { items, log }, 4300)).toEqual([
      { name: 'lightStopped', value: 0, ai: 0 },
      { name: 'keyDelay', value: 1000, ai: 0 },
    ])
  })

  it('止まりながら探し、見つけてからも時間がかかればAIらしい', () => {
    const log = [away(0), away(100), away(3000), away(3100), onKey(6000)]
    expect(flashlight.measure({}, { items, log }, 11_000)).toEqual([
      { name: 'lightStopped', value: 97, ai: 100 },
      { name: 'keyDelay', value: 5000, ai: 100 },
    ])
  })

  it('一度通り過ぎた鍵は、最後に照らし始めてからの時間で測る', () => {
    const log = [away(0), onKey(500), away(1000), onKey(1500)]
    expect(flashlight.measure({}, { items, log }, 2000).at(-1)).toMatchObject({ name: 'keyDelay', value: 500 })
  })

  it('鍵を照らさずに押したら、探し方だけを測る', () => {
    expect(flashlight.measure({}, { items, log: [away(0), away(100)] }, 5000)).toEqual([
      { name: 'lightStopped', value: 98, ai: 100 },
    ])
    expect(flashlight.measure({}, { items, log: [] }, 0)).toEqual([])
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
