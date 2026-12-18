import { DurableObject } from 'cloudflare:workers'
import type { Challenge, Verdict } from '@captchlm/shared'
import { tracing } from '../challenges/tracing'

const challenges = { tracing }

interface State {
  type: Challenge['type']
  expiresAt: number
  attemptsLeft: number
  passed: boolean
  solution: number
}

export class ChallengeSession extends DurableObject<Env> {
  async issue(type: Challenge['type']) {
    const expiresAt = Date.now() + 5 * 60_000
    const { data, solution } = challenges[type].issue()
    const state: State = { type, expiresAt, attemptsLeft: 3, passed: false, solution }
    await this.ctx.storage.setAlarm(expiresAt)
    await this.ctx.storage.put('state', state)
    return { type, expiresAt, data }
  }

  async verify(answer: unknown) {
    return this.ctx.storage.transaction(async storage => {
      const state = await storage.get<State>('state')
      if (!state || Date.now() >= state.expiresAt) return 'expired'
      if (state.passed || !state.attemptsLeft) return 'closed'

      const correct = challenges[state.type].judge(answer, state.solution)
      if (correct === null) return 'invalid'

      state.attemptsLeft--
      state.passed = correct
      await storage.put('state', state)
      return { correct, attemptsLeft: state.attemptsLeft } satisfies Verdict
    })
  }

  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}
