import type { Answer, Challenge, FlashlightAction, FlashlightActionResult, Verdict } from '@captchlm/shared'
import { post } from './client'

export function issueChallenge(type: Challenge['type']) {
  return post<Challenge>('/challenges', { type })
}

export function actChallenge(id: string, action: FlashlightAction) {
  return post<FlashlightActionResult>(`/challenges/${id}/action`, action)
}

export function verifyChallenge(id: string, answer: Answer) {
  return post<Verdict>(`/challenges/${id}/verify`, answer)
}
