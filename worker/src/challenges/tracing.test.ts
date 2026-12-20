import { describe, expect, it } from 'vitest'
import { makeSteps, tracing } from './tracing'

const runs = 500
const restingHeights = [72, 216, 360, 504, 648]

describe('makeSteps', () => {
  it('A の経路が行き先に着き、2回以上入れ替わり、1回以上折り返す', () => {
    for (let destination = 0; destination < 5; destination++) {
      for (let i = 0; i < runs / 5; i++) {
        let lane = 0
        let swaps = 0
        let feints = 0
        for (const step of makeSteps(destination)) {
          const move = step[lane]
          if (move.swap) {
            lane += move.direction
            swaps++
          } else if (move.direction) {
            feints++
          }
        }
        expect(lane).toBe(destination)
        expect(swaps).toBeGreaterThanOrEqual(2)
        expect(feints).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('各ステップで隣り合う2組だけが向かい合って動く', () => {
    for (let i = 0; i < runs; i++) {
      for (const step of makeSteps(i % 5)) {
        const uppers = step.flatMap((move, row) => (move.direction === 1 ? [row] : []))
        expect(uppers).toHaveLength(2)
        for (const upper of uppers) {
          expect(step[upper + 1].direction).toBe(-1)
          expect(step[upper + 1].swap).toBe(step[upper].swap)
        }
        expect(step.filter(move => move.direction === 0)).toHaveLength(1)
      }
    }
  })
})

describe('tracing.issue', () => {
  it('公開データには描画に必要な項目だけが含まれる', () => {
    const { data } = tracing.issue()
    expect(Object.keys(data).sort()).toEqual(['choices', 'durationMs', 'frames', 'start'])
    expect(data.start).toBe('A')
    expect(data.choices).toEqual([1, 2, 3, 4, 5])
    expect(data.durationMs).toBe(3000)
  })

  it('各フレームは5点の Y 座標を上から順に並べたもの', () => {
    for (let i = 0; i < 20; i++) {
      const { frames } = tracing.issue().data
      expect(frames).toHaveLength(6 * 30 + 1)
      for (const frame of frames) {
        expect(frame).toHaveLength(5)
        expect(frame).toEqual([...frame].sort((a, b) => a - b))
        for (const y of frame) {
          expect(Number.isInteger(y)).toBe(true)
          expect(y).toBeGreaterThanOrEqual(0)
          expect(y).toBeLessThanOrEqual(720)
        }
      }
      expect(frames[0]).toEqual(restingHeights)
      expect(frames.at(-1)).toEqual(restingHeights)
    }
  })

  it('描画フレームから追った A の到着先が正解と一致する', () => {
    for (let i = 0; i < runs; i++) {
      const { data, solution } = tracing.issue()
      let lane = 0
      // 交差時だけ隣の点と同じ高さになる。折り返しでは順番が変わらない。
      for (const frame of data.frames) {
        if (frame[lane] === frame[lane + 1]) lane++
        else if (frame[lane] === frame[lane - 1]) lane--
      }
      expect(data.choices[lane]).toBe(solution)
    }
  })

  it('正解は選択肢のどれかで、5つすべてが出題される', () => {
    const seen = new Set<number>()
    for (let i = 0; i < runs; i++) {
      const { data, solution } = tracing.issue()
      expect(data.choices).toContain(solution)
      seen.add(solution)
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5])
  })
})

describe('tracing.judge', () => {
  it('正解なら true、不正解なら false', () => {
    expect(tracing.judge({ choice: 3 }, 3)).toBe(true)
    expect(tracing.judge({ choice: 2 }, 3)).toBe(false)
  })

  it.each([
    ['null', null],
    ['文字列', 'choice'],
    ['choice がない', {}],
    ['choice が文字列', { choice: '3' }],
    ['choice が範囲外', { choice: 6 }],
    ['choice が小数', { choice: 2.5 }],
  ])('%s なら不正な入力として null', (_, answer) => {
    expect(tracing.judge(answer, 3)).toBeNull()
  })
})

describe('tracing.measure', () => {
  it('再生が終わってから回答するまでの時間を測る', () => {
    const ai = (delayMs: number) => tracing.measure({ choice: 1, delayMs })![0].ai
    expect([0, 3000, 4500, 6000, 60_000].map(ai)).toEqual([0, 0, 50, 100, 100])
  })

  it.each([[{}], [{ delayMs: '1' }], [{ delayMs: -1 }]])('%j なら不正な入力として null', answer => {
    expect(tracing.measure(answer)).toBeNull()
  })
})
