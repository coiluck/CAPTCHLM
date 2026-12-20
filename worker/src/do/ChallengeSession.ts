import { DurableObject } from 'cloudflare:workers'
import {
  actionLimit, type AnamorphosisAngles, type Challenge, type FlashlightActionResult, type Signal, type Verdict,
} from '@captchlm/shared'
import { tracing } from '../challenges/tracing'
import { anamorphosis } from '../challenges/anamorphosis'
import { net, type NetSolution } from '../challenges/net'
import { flashlight, type FlashlightSolution } from '../challenges/flashlight'

type Solutions = {
  tracing: number
  anamorphosis: AnamorphosisAngles
  net: NetSolution
  flashlight: FlashlightSolution
}
const challenges: {
  [K in Challenge['type']]: {
    issue(): { data: Extract<Challenge, { type: K }>['data'], solution: Solutions[K] }
    judge(answer: unknown, solution: Solutions[K]): boolean | null
    /** 操作の人間らしさを測る。judge で形を確かめた回答だけを渡す。 */
    measure(answer: object, solution: Solutions[K], now: number): Signal[] | null
  }
} = { tracing, anamorphosis, net, flashlight }

// 点群は、ドラッグの手が止まるたびに自動で判定するので多めにする。
// 展開図は、同じ動きをもう一度見ると押す時刻を先に計算できるので、1回だけ答えられる。
// 懐中電灯は、見えている物を押したときにだけ回答になるので、1回で決める。
const attempts: Record<Challenge['type'], number> = { tracing: 3, anamorphosis: 30, net: 1, flashlight: 1 }

interface State<K extends Challenge['type'] = Challenge['type']> {
  type: K
  solution: Solutions[K]
  expiresAt: number
  attemptsLeft: number
  actionsLeft: number
  passed: boolean
}

function judge<K extends Challenge['type']>(answer: unknown, { type, solution }: State<K>) {
  const correct = challenges[type].judge(answer, solution)
  const signals = correct === null ? null : challenges[type].measure(answer as object, solution, Date.now())
  return correct === null || !signals ? null : { correct, signals }
}

export class ChallengeSession extends DurableObject<Env> {
  async issue(type: Challenge['type']) {
    const expiresAt = Date.now() + 5 * 60_000
    const { data, solution } = challenges[type].issue()
    const state: State = {
      type, expiresAt, attemptsLeft: attempts[type], actionsLeft: actionLimit, passed: false, solution,
    }
    await this.ctx.storage.setAlarm(expiresAt)
    await this.ctx.storage.put('state', state)
    return { type, expiresAt, data }
  }

  async act(action: unknown) {
    return this.ctx.storage.transaction(async storage => {
      const state = await storage.get<State>('state')
      if (!state || Date.now() >= state.expiresAt) return 'expired'
      if (state.passed || !state.attemptsLeft || !state.actionsLeft) return 'closed'
      if (state.type !== 'flashlight') return 'invalid'

      const { solution } = state as State<'flashlight'>
      const now = Date.now()
      const result = flashlight.act(action, solution, now)
      if (!result) return 'invalid'

      solution.log.push({ ...result.light, at: now })
      state.actionsLeft--
      await storage.put('state', state)
      return { ...result, actionsLeft: state.actionsLeft } satisfies FlashlightActionResult
    })
  }

  async verify(answer: unknown) {
    return this.ctx.storage.transaction(async storage => {
      const state = await storage.get<State>('state')
      if (!state || Date.now() >= state.expiresAt) return 'expired'
      if (state.passed || !state.attemptsLeft) return 'closed'

      const judged = judge(answer, state)
      if (!judged) return 'invalid'

      state.attemptsLeft--
      state.passed = judged.correct
      await storage.put('state', state)
      const { solution } = state
      const endStar = typeof solution === 'object' && 'tops' in solution ? solution.endStar : undefined
      return { ...judged, attemptsLeft: state.attemptsLeft, endStar } satisfies Verdict
    })
  }

  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}
