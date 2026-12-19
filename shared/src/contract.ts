export { rotation } from './rotation.ts'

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

export type Point = [number, number, number]

export interface AnamorphosisData {
  points: Point[]
  colors: number[]
  /** 最初に表示する向き */
  start: AnamorphosisAnswer
}

/** 各軸の回転角（度） */
export interface AnamorphosisAnswer {
  x: number
  y: number
}

export type Answer = TracingAnswer | AnamorphosisAnswer

export type Challenge = {
  challengeId: string
  expiresAt: number
} & (
  | { type: 'tracing', data: TracingData }
  | { type: 'anamorphosis', data: AnamorphosisData }
)

export interface Verdict {
  correct: boolean
  attemptsLeft: number
}
