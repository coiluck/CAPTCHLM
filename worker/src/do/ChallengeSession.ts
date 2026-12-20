import { DurableObject } from 'cloudflare:workers'
import {
  actionLimit, type ActionResult, type AnamorphosisAngles, type Challenge, type Signal, type Verdict,
} from '@captchlm/shared'
import { tracing } from '../challenges/tracing'
import { anamorphosis } from '../challenges/anamorphosis'
import { net, type NetSolution } from '../challenges/net'
import { flashlight, type FlashlightSolution } from '../challenges/flashlight'
import { fishing, type FishingSolution } from '../challenges/fishing'
import { weight, type WeightSolution } from '../challenges/weight'
import { pursuit, type PursuitSolution } from '../challenges/pursuit'
import { dots, type DotsSolution } from '../challenges/dots'

type Solutions = {
  tracing: number
  anamorphosis: AnamorphosisAngles
  net: NetSolution
  flashlight: FlashlightSolution
  fishing: FishingSolution
  weight: WeightSolution
  pursuit: PursuitSolution
  dots: DotsSolution
}
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
const challenges: {
  [K in Challenge['type']]: {
    issue(): { data: Extract<Challenge, { type: K }>['data'], solution: Solutions[K] }
    /** 操作に応じて見せてよいデータを返し、操作を solution に記録する。 */
    act?(action: unknown, solution: Solutions[K], now: number): DistributiveOmit<ActionResult, 'actionsLeft'> | null
    judge(answer: unknown, solution: Solutions[K]): boolean | null
    /** 回答を締め切ったあとに見せるデータ */
    reveal?(solution: Solutions[K]): Pick<Verdict, 'endStar' | 'weights' | 'outline'>
    /** 操作の人間らしさを測る。judge で形を確かめた回答だけを渡す。 */
    measure(answer: object, solution: Solutions[K], now: number): Signal[] | null
  }
} = { tracing, anamorphosis, net, flashlight, fishing, weight, pursuit, dots }

export function isChallengeType(value: unknown): value is Challenge['type'] {
  return typeof value === 'string' && Object.hasOwn(challenges, value)
}

// 点群は、ドラッグの手が止まるたびに自動で判定するので多めにする。
// 展開図は、同じ動きをもう一度見ると押す時刻を先に計算できるので、1回だけ答えられる。
// 懐中電灯は見えている物を押したときに、重さ当ては箱を台にのせたときにだけ回答になるので、1回で決める。
// 動くドットは6択なので、当てずっぽうで通らないように1回だけ答えられる。
const attempts: Record<Challenge['type'], number> = {
  tracing: 3, anamorphosis: 30, net: 1, flashlight: 1, fishing: 1, weight: 1, pursuit: 1, dots: 1,
}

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

function act<K extends Challenge['type']>(action: unknown, { type, solution }: State<K>) {
  return challenges[type].act?.(action, solution, Date.now())
}

function reveal<K extends Challenge['type']>({ type, solution }: State<K>) {
  return challenges[type].reveal?.(solution)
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

      const result = act(action, state)
      if (!result) return 'invalid'

      state.actionsLeft--
      await storage.put('state', state)
      return { ...result, actionsLeft: state.actionsLeft } satisfies ActionResult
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
      const closed = state.passed || !state.attemptsLeft
      return { ...judged, attemptsLeft: state.attemptsLeft, ...closed && reveal(state) } satisfies Verdict
    })
  }

  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}
