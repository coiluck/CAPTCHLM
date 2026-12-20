import { describe, expect, it } from 'vitest'
import { dotPosition, dots as rule, shapes, type DotsData } from '@captchlm/shared'
import { dots } from './dots'

const problems = Array.from({ length: 100 }, () => dots.issue())

function isReversed({ reversed }: DotsData, index: number) {
  return atob(reversed).charCodeAt(index >> 3) >> (index & 7) & 1
}

describe('dots.issue', () => {
  it('公開データには描画に必要な項目だけが含まれる', () => {
    expect(Object.keys(problems[0].data).sort()).toEqual(['flow', 'reversed'])
  })

  it('6つの形がすべて出題され、キャンバスに収まる', () => {
    expect(new Set(problems.map(({ solution }) => solution.shape)).size).toBe(Object.keys(shapes).length)
    for (const { solution } of problems) {
      for (const [x, y] of solution.outline) {
        expect(Math.abs(x - rule.width / 2)).toBeLessThan(rule.width / 2)
        expect(Math.abs(y - rule.height / 2)).toBeLessThan(rule.height / 2)
      }
    }
  })

  it('形の面積の分だけ、中の点が逆に流れる', () => {
    for (const { data, solution: { outline } } of problems) {
      const area = Math.abs(outline.reduce((sum, [x, y], i) => {
        const [nextX, nextY] = outline[(i + 1) % outline.length]
        return sum + x * nextY - nextX * y
      }, 0)) / 2
      const bytes = atob(data.reversed)
      expect(bytes).toHaveLength(rule.count / 8)
      let count = 0
      for (let i = 0; i < rule.count; i++) count += bytes.charCodeAt(i >> 3) >> (i & 7) & 1
      const reach = rule.speed * rule.life / 1000
      expect(count / rule.count).toBeCloseTo(area / (rule.width + reach) / (rule.height + reach), 2)
    }
  })

  it('形の真ん中は逆に、キャンバスの端はそのまま流れる', () => {
    for (const { data, solution: { outline } } of problems) {
      const mean = (axis: 0 | 1) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length
      const [middleX, middleY] = [mean(0), mean(1)]
      for (let i = 0; i < 2000; i++) {
        const { x, y } = dotPosition(i)
        if (Math.hypot(x - middleX, y - middleY) < 50) expect(isReversed(data, i)).toBe(1)
        if (x < 20 || x > rule.width - 20 || y < 20 || y > rule.height - 20) expect(isReversed(data, i)).toBe(0)
      }
    }
  })
})

describe('dotPosition', () => {
  it('点の候補は、どこも同じくらいの数になる', () => {
    const counts = new Array(96).fill(0)
    for (let i = 0; i < rule.count; i++) {
      const { x, y } = dotPosition(i)
      if (x >= 0 && x < rule.width && y >= 0 && y < rule.height) counts[Math.floor(y / 80) * 12 + Math.floor(x / 80)]++
    }
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(1.03)
  })
})

describe('dots.judge', () => {
  const solution = { ...problems[0].solution, shape: 'star' as const }

  it('正解なら true、不正解なら false', () => {
    expect(dots.judge({ shape: 'star' }, solution)).toBe(true)
    expect(dots.judge({ shape: 'heart' }, solution)).toBe(false)
  })

  it.each([
    ['null', null],
    ['shape がない', {}],
    ['選択肢にない形', { shape: 'moon' }],
    ['shape が文字列ではない', { shape: ['star'] }],
  ])('%s なら不正な入力として null', (_, answer) => {
    expect(dots.judge(answer, solution)).toBeNull()
  })
})

describe('dots.measure', () => {
  const measure = (total: number) => dots.measure({}, { ...problems[0].solution, issuedAt: 1000 }, 1000 + total)

  it('出題から回答までの時間を測る', () => {
    expect([500, 8000, 14_000, 20_000, 60_000].map(total => measure(total)[0].ai)).toEqual([0, 0, 50, 100, 100])
  })

  it('見て答えられる時間より早く回答したら、それだけでAIとみなす', () => {
    expect(measure(100)).toEqual([{ name: 'totalTooShort', value: 100, ai: 100 }])
  })
})
