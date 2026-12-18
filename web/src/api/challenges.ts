import type { Challenge, TracingAnswer, Verdict } from '@captchlm/shared'
import { post } from './client'

export function issueChallenge(type: Challenge['type']) {
  return post<Challenge>('/challenges', { type })
}

export function verifyChallenge(id: string, answer: TracingAnswer) {
  return post<Verdict>(`/challenges/${id}/verify`, answer)
}
