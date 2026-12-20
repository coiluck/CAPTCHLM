import { describe, expect, it } from 'vitest'
import { isPursuitOver, startPursuit, stepPursuit, type PursuitAnswer, type PursuitData } from '@captchlm/shared'
import { pursuit } from './pursuit'

const issuedAt = 1000

const problems = Array.from({ length: 200 }, () => pursuit.issue().data)

interface Seen {
  x: number
  y: number
  vx: number
  vy: number
}
type Player = (seen: Seen[], net: { x: number, y: number }, tick: number) => { x: number, y: number }

function play(data: PursuitData, player: Player) {
  const state = startPursuit(data)
  const moves: PursuitAnswer['moves'] = []
  const seen: Seen[] = []
  let net = data.start
  while (!isPursuitOver(state)) {
    seen.push({ ...state })
    const { x, y } = player(seen, net, state.tick)
    const next = { x: Math.round(x), y: Math.round(y) }
    if (next.x !== net.x || next.y !== net.y) moves.push([state.tick, next.x, next.y])
    net = next
    stepPursuit(state, data.turns, net)
  }
  return { moves, caught: state.progress >= 1 }
}

// 0.2秒遅れて見た位置から少し先を読み、網をなめらかに動かす人
const person: Player = (seen, net) => {
  const { x, y, vx, vy } = seen.at(-25) ?? seen[0]
  return { x: net.x + (x + vx * .15 - net.x) * .1, y: net.y + (y + vy * .15 - net.y) * .1 }
}
// 2秒ごとに、2秒前に見た位置へ網を飛ばすエージェント
const agent: Player = (seen, net, tick) => tick && tick % 240 === 0 ? seen.at(-240)! : net
// ちょうちょの位置を読み取って、ぴったり追うプログラム
const program: Player = seen => seen.at(-1)!

function rate(player: Player) {
  return problems.filter(data => play(data, player).caught).length / problems.length
}

// 出題から seconds 秒後に回答したときの結果
function measure(answer: PursuitAnswer, data: PursuitData, seconds = 15) {
  return pursuit.measure(answer, { data, issuedAt }, issuedAt + seconds * 1000)
}

describe('pursuit', () => {
  it('ちょうちょはキャンバスの中を飛ぶ', () => {
    for (const data of problems) {
      const state = startPursuit(data)
      while (!isPursuitOver(state)) {
        stepPursuit(state, data.turns, { x: -1000, y: -1000 })
        expect(Math.abs(state.x - 480)).toBeLessThan(400)
        expect(Math.abs(state.y - 320)).toBeLessThan(240)
      }
    }
  })

  it('人間の反応の速さならつかまえられて、2秒ごとの操作ではつかまえられない', () => {
    expect(rate(person)).toBeGreaterThan(.95)
    expect(rate(agent)).toBeLessThan(.05)
  })

  it('網を動かさなければ、ほとんどつかまえられない', () => {
    expect(problems.filter(data => pursuit.judge({ moves: [] }, { data, issuedAt })).length).toBeLessThan(10)
  })

  it('画面での結果と、Worker で再現した結果が一致する', () => {
    for (const player of [person, agent, program]) {
      for (const data of problems) {
        const { moves, caught } = play(data, player)
        // JSON で送っても変わらないことも確かめる。
        expect(pursuit.judge(JSON.parse(JSON.stringify({ moves })), JSON.parse(JSON.stringify({ data, issuedAt })))).toBe(caught)
      }
    }
  })

  it('操作のしかたで、人間らしさが分かれる', () => {
    for (const data of problems) {
      expect(measure(play(data, person), data)).toEqual([{ name: 'netStopped', value: expect.any(Number), ai: 0 }])
      expect(measure(play(data, agent), data)).toEqual([{ name: 'netStopped', value: expect.any(Number), ai: 100 }])
      expect(measure(play(data, program), data)).toEqual([{ name: 'netTooClose', value: expect.any(Number), ai: 100 }])
    }
  })

  it('遊ぶのにかかるはずの時間より早く回答したら、それだけでAIとみなす', () => {
    expect(measure(play(problems[0], person), problems[0], .5)).toEqual([{ name: 'totalTooShort', value: 500, ai: 100 }])
  })

  it.each([
    ['null', null],
    ['moves がない', {}],
    ['座標が足りない', { moves: [[0, 1]] }],
    ['座標が数ではない', { moves: [[0, 1, '2']] }],
    ['時刻が戻る', { moves: [[5, 1, 1], [4, 1, 1]] }],
    ['時刻が負', { moves: [[-1, 1, 1]] }],
    ['多すぎる', { moves: Array.from({ length: 1441 }, () => [0, 1, 1]) }],
  ])('%s なら不正な入力として null', (_, answer) => {
    expect(pursuit.judge(answer, { data: problems[0], issuedAt })).toBeNull()
  })
})
