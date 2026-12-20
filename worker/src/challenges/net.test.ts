import { describe, expect, it } from 'vitest'
import { makeProblem, net, render, turnStart } from './net'
import { foldNet, multiply, normal, turnMatrix, viewMatrix, type Matrix } from './netGeometry'

const problems = Array.from({ length: 500 }, makeProblem)
const rendered = problems.map(problem => ({ problem, ...render(problem) }))

// 各回転のあとの★の面の向き
function poses({ faces, star, turns }: typeof problems[number]) {
  let pose = foldNet(faces, 1)[star].matrix
  return [pose, ...turns.map(turn => pose = multiply(turnMatrix(turn), pose))]
}

describe('makeProblem', () => {
  it('展開図は3段以内で重なりがなく、折ると立方体になる', () => {
    for (const { faces } of problems) {
      const flat = foldNet(faces, 0).map(face => face.center.map(Math.round))
      expect(new Set(flat.map(String)).size).toBe(6)
      const rows = flat.map(([, y]) => y)
      expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(2)

      const cube = foldNet(faces, 1)
      for (const { center, matrix } of cube) {
        normal(matrix).forEach((value, i) => expect(center[i]).toBeCloseTo(value / 2))
      }
      expect(new Set(cube.map(face => face.center.map(value => Math.round(value * 2) || 0).join())).size).toBe(6)
    }
  })

  it('★の面は折り終わるまで見えている', () => {
    for (const { faces, star } of problems) {
      for (let fold = 0; fold <= 1; fold += .02) {
        expect(normal(multiply(viewMatrix(fold), foldNet(faces, fold)[star].matrix))[2]).toBeGreaterThan(0)
      }
    }
  })

  it('★が上に来る回が正解と一致し、最初は上にない', () => {
    for (const problem of problems) {
      const tops = poses(problem).map(pose => normal(pose)[1] < -.9)
      expect(tops).toEqual([false, ...problem.tops])
    }
  })

  it('★が上に来るのは1〜3回で、続けては来ず、すべての組み合わせが出る', () => {
    const seen = new Set<string>()
    for (const { tops } of problems) {
      const total = tops.filter(Boolean).length
      expect(tops).toHaveLength(6)
      expect(total).toBeGreaterThanOrEqual(1)
      expect(total).toBeLessThanOrEqual(3)
      expect(tops.some((isTop, i) => isTop && tops[i + 1])).toBe(false)
      seen.add(tops.join())
    }
    expect(seen.size).toBe(20)
  })

  it('★は見えない面に続けて2回入らない', () => {
    for (const problem of problems) {
      const hidden = poses(problem).map(pose => normal(multiply(viewMatrix(1), pose))[2] < 0)
      expect(hidden.some((value, i) => value && hidden[i + 1])).toBe(false)
    }
  })
})

describe('render', () => {
  const frameIndex = ({ frames, durationMs }: typeof rendered[number]['data'], now: number) =>
    Math.round(now / durationMs * (frames.length - 1))
  const middle = (points: number[]) => [0, 1].map(axis => {
    const values = points.filter((_, i) => i % 2 === axis)
    return values.reduce((sum, value) => sum + value) / values.length
  })

  it('公開データには描画に必要な項目だけが含まれる', () => {
    const { data } = net.issue()
    expect(Object.keys(data).sort()).toEqual(['durationMs', 'frames', 'star', 'starMs'])
  })

  it('面は canvas に収まる整数の座標で、頂点はいちばん上から始まる', () => {
    const valid = ([shade, ...points]: number[]) => {
      const ys = points.filter((_, i) => i % 2)
      return shade >= 0 && points.length === 8 && points[1] === Math.min(...ys)
        && points.every((value, i) => Number.isInteger(value) && value > 0 && value < (i % 2 ? 640 : 960))
    }
    for (const { data } of rendered) {
      expect(data.frames.flat().filter(face => !valid(face))).toEqual([])
    }
  })

  it('止まっている立方体のフレームは、どの回でもどの問題でも同じ', () => {
    const still = rendered[0].data.frames.at(-1)
    expect(still).toHaveLength(3)
    for (const { data } of rendered) {
      for (let i = 0; i <= 6; i++) {
        expect(data.frames[frameIndex(data, turnStart(i) - 100)]).toEqual(still)
      }
    }
  })

  it('同じ回転は、どの回に来ても同じフレームになる', () => {
    const { faces, star } = problems[0]
    const turns = (['x', 'y', 'z'] as const).map(axis => ({ axis, angle: 90 }))
    const { data } = render({ faces, star, turns: [...turns, ...turns] })
    // 3回ぶん（2.7秒）後のフレームと比べる。時刻の端数で1フレームずれることがある。
    for (let i = 0; i < 3; i++) {
      const a = data.frames[frameIndex(data, turnStart(i) + 325)].flat()
      const b = data.frames[frameIndex(data, turnStart(i + 3) + 325)].flat()
      a.forEach((value, j) => expect(Math.abs(value - b[j])).toBeLessThan(25))
    }
  })

  it('フレームだけを追った★の面の行き先が、問題の動きと一致する', () => {
    let tracked = 0
    for (const { problem, data } of rendered) {
      const { frames } = data
      const follow = (from: number, to: number, start: number[]) => {
        let current: number[] | undefined = start
        for (let i = from; current && i <= to; i++) {
          const [x, y]: number[] = current
          current = frames[i].map(([, ...points]) => middle(points))
            .sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))
            .find(([nextX, nextY]) => Math.hypot(nextX - x, nextY - y) < 30)
        }
        return current
      }
      const still = frames.at(-1)!.map(([, ...points]) => middle(points))
      const [topFace] = [...still].sort((a, b) => a[1] - b[1])
      const [front, right] = still.filter(face => face !== topFace).sort((a, b) => a[0] - b[0])
      const sideOf = (pose: Matrix) => {
        const [x, y, z] = normal(pose).map(Math.round)
        return x === 1 ? right : y === -1 ? topFace : z === 1 ? front : undefined
      }
      const sides = poses(problem).map(sideOf)

      expect(follow(0, frameIndex(data, turnStart(0) - 50), middle(data.star))).toEqual(sides[0])
      problem.turns.forEach((_, i) => {
        // 回転の前後どちらも見える面にあるときだけ、途切れずに追える。
        if (!sides[i] || !sides[i + 1]) return
        const end = follow(frameIndex(data, turnStart(i)), frameIndex(data, turnStart(i + 1) - 50), sides[i]!)
        expect(end).toEqual(sides[i + 1])
        tracked++
      })
    }
    expect(tracked).toBeGreaterThan(50)
  })

  it('再生後の★は、見える面にあるときだけ、その面の中央に出る', () => {
    for (const { problem, data, endStar } of rendered) {
      const [x, y, z] = normal(poses(problem).at(-1)!).map(Math.round)
      expect(endStar !== undefined).toBe(x === 1 || y === -1 || z === 1)
      if (!endStar) continue
      const star = middle(endStar)
      const distances = data.frames.at(-1)!.map(([, ...points]) => Math.hypot(...middle(points).map((v, i) => v - star[i])))
      expect(Math.min(...distances)).toBeLessThan(5)
    }
  })
})

describe('net.judge', () => {
  const solution = { tops: [false, true, false, false, true, false] }
  // 回転が半分進んで★が上を向いた時点から delay ミリ秒後
  const tap = (index: number, delay = 350) => turnStart(index) + 325 + delay

  it('上に来るたびに1回ずつ押せば正解', () => {
    expect(net.judge({ taps: [tap(1), tap(4)] }, solution)).toBe(true)
  })

  it('転がり始める前のタップは数えない', () => {
    expect(net.judge({ taps: [0, turnStart(0) - 1, tap(1), tap(4)] }, solution)).toBe(true)
  })

  it('押し忘れ、余分なタップ、二度押しは不正解', () => {
    for (const taps of [
      [],
      [tap(1)],
      [tap(1), tap(3), tap(4)],
      [tap(1), tap(1, 400), tap(4)],
      [turnStart(0), tap(1), tap(4)],
      [tap(1), tap(4), tap(6)],
    ]) {
      expect(net.judge({ taps }, solution)).toBe(false)
    }
  })

  it('上を向く0.1秒前から0.8秒後までのタップを受け付ける', () => {
    expect(net.judge({ taps: [tap(1, -100), tap(4, 799)] }, solution)).toBe(true)
    expect(net.judge({ taps: [tap(1, -101), tap(4)] }, solution)).toBe(false)
    expect(net.judge({ taps: [tap(1), tap(4, 800)] }, solution)).toBe(false)
  })

  it('最後の回に上に来た場合も、受付が終わるまで再生が続く', () => {
    expect(rendered[0].data.durationMs).toBeGreaterThanOrEqual(tap(5, 800))
  })

  it.each([
    ['null', null],
    ['taps がない', { choice: 1 }],
    ['taps が配列でない', { taps: 5000 }],
    ['taps に文字列がある', { taps: ['5000'] }],
    ['taps に null がある', { taps: [null] }],
  ])('%s なら不正な入力として null', (_, answer) => {
    expect(net.judge(answer, solution)).toBeNull()
  })
})

describe('net.measure', () => {
  const tops = [true, false, true, false, true, false]
  // 3回の「上に来た」時刻から、それぞれ指定した時間だけ遅れて押す。
  const measure = (...delays: (number | null)[]) => net.measure({
    taps: delays.flatMap((delay, i) => delay === null ? [] : [turnStart(i * 2) + 325 + delay]),
  }, { tops })

  it('★が上に来てから押すまでの平均の遅れを測る', () => {
    expect(measure(200, 300, 400)).toEqual([{ name: 'tapDelay', value: 300, ai: 0 }])
    expect(measure(1300, 1200, 1100)).toEqual([{ name: 'tapDelay', value: 1200, ai: 100 }])
  })

  it('押せなかった回は、AIらしいとみなす', () => {
    expect(measure(300, null, 310)).toEqual([{ name: 'tapMissed', value: 1, ai: 33 }])
    expect(measure(null, null, null)).toEqual([{ name: 'tapMissed', value: 3, ai: 100 }])
  })

  it('遅れがそろいすぎていれば、AIらしいとみなす', () => {
    expect(measure(300, 301, 300)).toEqual([{ name: 'tapSpread', value: 1, ai: 100 }])
  })
})
