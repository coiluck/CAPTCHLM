import { describe, expect, it } from 'vitest'
import { startFishing, stepFishing, isFishingOver, type FishingAnswer } from '@captchlm/shared'
import { fishing } from './fishing'

const issuedAt = 1000

const problems = Array.from({ length: 200 }, () => fishing.issue().solution.pulls)

// 浮きの位置を delay 刻みだけ遅れて見て、中央へ戻す向きを押す人
function play(pulls: typeof problems[number], delay: number) {
  const state = startFishing()
  const presses: FishingAnswer['presses'] = []
  const seen: number[] = []
  let direction = 0
  while (!isFishingOver(state)) {
    seen.push(state.position + state.speed * .12 - 50)
    const offset = seen.at(-1 - delay) ?? 0
    const next = offset > 5 ? -1 : offset < -5 ? 1 : 0
    if (next !== direction) presses.push([state.tick, direction = next])
    stepFishing(state, pulls, direction)
  }
  return { presses, caught: state.progress >= 1 }
}

function rate(delay: number) {
  return problems.filter(pulls => play(pulls, delay).caught).length / problems.length
}

// 出題から seconds 秒後に回答したときの結果
function measure(answer: FishingAnswer, pulls: typeof problems[number], seconds = 15) {
  return fishing.measure(answer, { pulls, issuedAt }, issuedAt + seconds * 1000)
}

describe('fishing', () => {
  it('人間の反応の速さなら釣れて、2秒遅れでは釣れない', () => {
    expect(rate(36)).toBeGreaterThan(.95)
    expect(rate(240)).toBeLessThan(.05)
  })

  it('何もしなければ釣れない', () => {
    for (const pulls of problems) expect(fishing.judge({ presses: [] }, { pulls, issuedAt })).toBe(false)
  })

  it('画面での結果と、Worker で再現した結果が一致する', () => {
    for (const delay of [30, 60, 120]) {
      for (const pulls of problems) {
        const { presses, caught } = play(pulls, delay)
        // JSON で送っても変わらないことも確かめる。
        expect(fishing.judge(JSON.parse(JSON.stringify({ presses })), JSON.parse(JSON.stringify({ pulls, issuedAt })))).toBe(caught)
      }
    }
  })

  it('反応の速さで、人間らしさが分かれる', () => {
    const mean = (delay: number) => problems
      .map(pulls => measure(play(pulls, delay), pulls)[0]?.ai ?? 0)
      .reduce((sum, ai) => sum + ai, 0) / problems.length
    expect(mean(36)).toBeLessThan(5)
    expect(mean(240)).toBeGreaterThan(70)
  })

  it('外側へ引かれ始めてから、反対のボタンを押すまでの時間を測る', () => {
    const pulls = [{ tick: 0, force: 30 }]
    expect(measure({ presses: [[60, -1]] }, pulls)).toEqual([{ name: 'reelDelay', value: 500, ai: 0 }])
    expect(measure({ presses: [] }, pulls)).toEqual([{ name: 'reelDelay', value: 1500, ai: 100 }])
  })

  it('回答までの時間が長くても、AIらしさは変わらない', () => {
    const answer = play(problems[0], 36)
    expect(measure(answer, problems[0], 200)).toEqual(measure(answer, problems[0], 15))
  })

  it('遊ぶのにかかるはずの時間より早く回答したら、それだけでAIとみなす', () => {
    expect(measure(play(problems[0], 36), problems[0], .5)).toEqual([{ name: 'totalTooShort', value: 500, ai: 100 }])
    // 最後まで釣れなかった記録は15秒かかる。
    expect(measure({ presses: [] }, problems[0], 14.9)[0].name).toBe('totalTooShort')
    expect(measure({ presses: [] }, problems[0], 15)[0].name).not.toBe('totalTooShort')
  })

  it.each([
    ['null', null],
    ['presses がない', {}],
    ['向きがおかしい', { presses: [[0, 2]] }],
    ['時刻が戻る', { presses: [[5, 1], [4, 0]] }],
    ['時刻が小数', { presses: [[.5, 1]] }],
    ['多すぎる', { presses: Array.from({ length: 1801 }, () => [0, 1]) }],
  ])('%s なら不正な入力として null', (_, answer) => {
    expect(fishing.judge(answer, { pulls: problems[0], issuedAt })).toBeNull()
  })
})
