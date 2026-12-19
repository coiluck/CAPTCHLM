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

export interface NetData {
  /**
   * 先頭と末尾を含む等間隔のフレーム。各フレームは、奥から順に並べた面の一覧。
   * 面は [影の濃さ（%）, x1, y1, …, x4, y4] で、座標は 960×640 のキャンバス上の値。
   */
  frames: number[][][]
  durationMs: number
  /** 再生の最初だけ見せる★の輪郭（x, y の繰り返し） */
  star: number[]
  starMs: number
}

/** タップした時刻（再生開始からのミリ秒） */
export interface NetAnswer {
  taps: number[]
}

export type Answer = TracingAnswer | AnamorphosisAnswer | NetAnswer

export type Challenge = {
  challengeId: string
  expiresAt: number
} & (
  | { type: 'tracing', data: TracingData }
  | { type: 'anamorphosis', data: AnamorphosisData }
  | { type: 'net', data: NetData }
)

export interface Verdict {
  correct: boolean
  attemptsLeft: number
  /** 展開図だけ：再生が終わったときの★の輪郭。見えない面にあるときはない。 */
  endStar?: number[]
}
