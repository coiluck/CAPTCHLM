import type { Challenge, Signal } from '@captchlm/shared'

export const questionCount = 3

/** 今回のプレイで終えた問題の合否と、操作の人間らしさ（出題順）。新しいプレイを始めると空になる。 */
export const results: { type: Challenge['type'], passed: boolean, signals: Signal[] }[] = []
