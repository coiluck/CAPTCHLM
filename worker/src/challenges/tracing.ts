import type { Signal, TracingData } from '@captchlm/shared'
import { grade, isAmount } from './signals'

const choices = [1, 2, 3, 4, 5]
const stepCount = 6
const samplesPerStep = 30

function makeStep() {
  const pairs = [[0, 2], [0, 3], [1, 3]]
  const moves = choices.map(() => ({ direction: 0, swap: false }))
  for (const upper of pairs[Math.floor(Math.random() * pairs.length)]) {
    const swap = Math.random() < .65
    moves[upper] = { direction: 1, swap }
    moves[upper + 1] = { direction: -1, swap }
  }
  return moves
}

export function makeSteps(destination: number) {
  // A が少なくとも2回入れ替わり、1回は折り返す経路を選ぶ。
  while (true) {
    const steps = Array.from({ length: stepCount }, makeStep)
    let lane = 0
    let swaps = 0
    let feints = 0
    for (const step of steps) {
      const move = step[lane]
      if (move.swap) {
        lane += move.direction
        swaps++
      } else if (move.direction) {
        feints++
      }
    }
    if (lane === destination && swaps >= 2 && feints >= 1) return steps
  }
}

function issue() {
  const destination = Math.floor(Math.random() * choices.length)
  const steps = makeSteps(destination)
  const frames: number[][] = []
  for (const step of steps) {
    for (let i = 0; i < samplesPerStep; i++) {
      const angle = Math.PI * i / samplesPerStep
      const crossing = 72 * (1 - Math.cos(angle))
      const feint = 46 * Math.sin(angle) ** 2
      const heights = step.map(({ direction, swap }, row) =>
        Math.round(72 + row * 144 + direction * (swap ? crossing : feint))
      )
      // 各フレームは上から順に並べ、点の同一性を持たせない。
      frames.push(heights.sort((a, b) => a - b))
    }
  }
  frames.push(frames[0])
  const data: TracingData = { frames, durationMs: stepCount * 500, start: 'A', choices }
  return { data, solution: choices[destination] }
}

export const tracing = {
  issue,
  judge(answer: unknown, solution: number) {
    if (!answer || typeof answer !== 'object' || !('choice' in answer)) return null
    const { choice } = answer
    if (typeof choice !== 'number' || !choices.includes(choice)) return null
    return choice === solution
  },
  // 再生が終われば行き先は決まっているので、見ていた人はすぐに答えられる。
  measure(answer: object): Signal[] | null {
    if (!('delayMs' in answer) || !isAmount(answer.delayMs)) return null
    return [{ name: 'answerDelay', value: Math.round(answer.delayMs), ai: grade('answerDelay', answer.delayMs) }]
  },
}
