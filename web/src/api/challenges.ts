import type { Action, ActionResult, Answer, Challenge, Verdict } from '@captchlm/shared'
import { post } from './client'

export function issueChallenge(type: Challenge['type']) {
  return post<Challenge>('/challenges', { type })
}

export function actChallenge(id: string, action: Action) {
  return post<ActionResult>(`/challenges/${id}/action`, action)
}

export function verifyChallenge(id: string, answer: Answer) {
  return post<Verdict>(`/challenges/${id}/verify`, answer)
}
