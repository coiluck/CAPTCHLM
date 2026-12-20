import { signalRanges } from '@captchlm/shared'

/** 人間らしい値を0、AIらしい値を100として、あいだを直線でつなぐ。 */
export function grade(name: keyof typeof signalRanges, value: number) {
  const [human, ai] = signalRanges[name]
  return Math.round(Math.max(0, Math.min(1, (value - human) / (ai - human))) * 100)
}

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2
}

/** 時間や量として使える、0以上の数か */
export function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
