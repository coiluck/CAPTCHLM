export interface TracingData {
  /** 720px 高のキャンバス上の各点の Y 座標。先頭と末尾を含む等間隔のフレーム。 */
  frames: number[][]
  durationMs: number
  start: string
  choices: number[]
}

export interface TracingAnswer {
  choice: number
}

export interface Challenge {
  challengeId: string
  expiresAt: number
  type: 'tracing'
  data: TracingData
}

export interface Verdict {
  correct: boolean
  attemptsLeft: number
}
