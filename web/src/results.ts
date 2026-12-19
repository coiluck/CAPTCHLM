import type { Challenge } from '@captchlm/shared'

export const questionCount = 3

/** 今回のプレイで終えた問題の合否（出題順）。新しいプレイを始めると空になる。 */
export const results: { type: Challenge['type'], passed: boolean }[] = []
