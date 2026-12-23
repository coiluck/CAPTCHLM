import type { ShapeName } from './dots.ts'

export { rotation } from './rotation.ts'
export * from './dots.ts'
export * from './fishing.ts'
export * from './pursuit.ts'

export interface TracingData {
  /** 720px 高のキャンバス上の各点の Y 座標。先頭と末尾を含む等間隔のフレーム。 */
  frames: number[][]
  durationMs: number
  start: string
  choices: number[]
}

export interface TracingAnswer {
  choice: number
  /** 最後の再生が終わってから、最初に回答するまでの時間 */
  delayMs: number
}

export type Point = [number, number, number]

export interface AnamorphosisData {
  points: Point[]
  colors: number[]
  /** 最初に表示する向き */
  start: AnamorphosisAngles
}

/** 各軸の回転角（度） */
export interface AnamorphosisAngles {
  x: number
  y: number
}

export interface AnamorphosisAnswer extends AnamorphosisAngles {
  /** これまでのドラッグで絵が動いた回数 */
  moves: number
  /** これまでのドラッグで回した角度の合計（度） */
  degrees: number
  /** 手を離してから次のドラッグを始めるまでの時間（ミリ秒） */
  pauses: number[]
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

export interface FlashlightData {
  /** 800×640 のキャンバス上の、光の半径 */
  radius: number
}

/** 光を向けたい位置 */
export interface FlashlightAction {
  x: number
  y: number
}

export interface FlashlightActionResult {
  /** 実際に光が当たっている位置。速すぎる移動には遅れてついてくる。 */
  light: FlashlightAction
  /** 光の中心から200以内で物があるマス。画面には光の中だけを描く。キャンバスを4刻みで分けた 200×160 マスの、左上から横方向に数えた番号。 */
  cells: number[]
  actionsLeft: number
}

/** 押した位置 */
export interface FlashlightAnswer {
  x: number
  y: number
}

export interface FishingData {
  /** 魚が引く速さ（負なら左）と、その速さになる時刻 */
  pulls: { tick: number, force: number }[]
}

export interface FishingAnswer {
  /** ボタンを押したり離したりした時刻と、その後の向き（-1: 左、0: 押していない、1: 右） */
  presses: [tick: number, direction: number][]
}

export interface PursuitData {
  /** 960×640 のキャンバス上の、ちょうちょの最初の位置 */
  start: { x: number, y: number }
  /** ちょうちょが飛ぶ速さ（1秒あたり）と、その速さになる時刻 */
  turns: { tick: number, vx: number, vy: number }[]
}

export interface PursuitAnswer {
  /** 網を動かした時刻と、その後の網の中心 */
  moves: [tick: number, x: number, y: number][]
}

export interface DotsData {
  /** 形のまわりの点が流れる向き（ラジアン） */
  flow: number
  /** 点の候補ごとに、逆向きに流れるなら1、そうでなければ0。8個ずつ下の桁から1バイトに詰め、base64 にしたもの。 */
  reversed: string
}

export interface DotsAnswer {
  shape: ShapeName
}

export interface WeightData {
  /** 960×560 のキャンバス上の、箱の元の場所 */
  homes: { x: number, y: number }[]
  /** 台にのせたときの箱の位置 */
  tray: { x: number, y: number }
}

/** 引いている箱の番号と、指の位置 */
export interface WeightAction {
  box: number
  x: number
  y: number
  /** 箱を離したか */
  release: boolean
}

export interface WeightActionResult {
  /** 箱の位置 */
  x: number
  y: number
  actionsLeft: number
}

/** 台にのせた箱の番号。時間切れなら null。 */
export interface WeightAnswer {
  box: number | null
}

/** 1問で操作を送れる回数 */
export const actionLimit = 200

export type Action = FlashlightAction | WeightAction
export type ActionResult = FlashlightActionResult | WeightActionResult
export type Answer =
  | TracingAnswer | AnamorphosisAnswer | NetAnswer | FlashlightAnswer | FishingAnswer | WeightAnswer
  | PursuitAnswer | DotsAnswer

export type Challenge = {
  challengeId: string
  expiresAt: number
} & (
  | { type: 'tracing', data: TracingData }
  | { type: 'anamorphosis', data: AnamorphosisData }
  | { type: 'net', data: NetData }
  | { type: 'flashlight', data: FlashlightData }
  | { type: 'fishing', data: FishingData }
  | { type: 'weight', data: WeightData }
  | { type: 'pursuit', data: PursuitData }
  | { type: 'dots', data: DotsData }
)

/** 操作の人間らしさを測った結果。合否には影響しない。 */
export interface Signal {
  name:
    /** 線たどり：再生が終わってから回答するまでの時間（ミリ秒） */
    | 'answerDelay'
    /** 点群：絵が1回動くごとに回った角度（度） */
    | 'dragStep'
    /** 点群：手を離してから次のドラッグを始めるまでの時間（ミリ秒） */
    | 'dragPause'
    /** 展開図：★が上に来てから押すまでの時間の平均（ミリ秒） */
    | 'tapDelay'
    /** 展開図：★が上に来たのに押せなかった回数。押せなかったときだけ、tapDelay の代わりに返す。 */
    | 'tapMissed'
    /** 展開図：押すまでの時間のばらつき（ミリ秒）。そろいすぎているときだけ、ほかの代わりに返す。 */
    | 'tapSpread'
    /** 懐中電灯：探しているあいだ、光が止まっていた割合（%） */
    | 'lightStopped'
    /** 懐中電灯：鍵が光に入ってから押すまでの時間（ミリ秒） */
    | 'keyDelay'
    /** 釣り：浮きが外側へ引かれ始めてから、反対のボタンを押すまでの時間の平均（ミリ秒） */
    | 'reelDelay'
    /** 釣り、マウス追跡、動くドット：出題から回答までの時間（ミリ秒）。遊ばずに API を直接呼んだとわかる短さのときだけ、ほかの代わりに返す。 */
    | 'totalTooShort'
    /** 重さ当て：引いて比べなかった箱の数 */
    | 'boxesLeft'
    /** 重さ当て：箱を引く指が、0.1秒あたりに動いた幅（キャンバスの幅に対する%） */
    | 'pullStep'
    /** マウス追跡：網が止まっていた割合（%） */
    | 'netStopped'
    /** マウス追跡：ちょうちょと網の中心のずれの平均（網の半径に対する%）。小さすぎるときだけ、ほかの代わりに返す。 */
    | 'netTooClose'
    /** 動くドット：出題から回答までの時間（ミリ秒） */
    | 'shapeDelay'
  value: number
  /** AIらしさ（0〜100） */
  ai: number
}

/** 指標ごとの境目。1つ目まではAIらしさ0、2つ目からは100。 */
export const signalRanges = {
  answerDelay: [3000, 6000],
  dragStep: [4, 10],
  dragPause: [1000, 4000],
  tapDelay: [700, 1000],
  lightStopped: [30, 70],
  keyDelay: [2000, 4000],
  reelDelay: [800, 1200],
  boxesLeft: [0, 2],
  pullStep: [15, 30],
  netStopped: [30, 70],
  shapeDelay: [8000, 20_000],
} as const satisfies Partial<Record<Signal['name'], [number, number]>>

export interface Verdict {
  correct: boolean
  attemptsLeft: number
  /** 測れる操作がなければ空 */
  signals: Signal[]
  /** 展開図だけ：再生が終わったときの★の輪郭。見えない面にあるときはない。 */
  endStar?: number[]
  /** 重さ当てだけ：それぞれの箱の重さ（kg） */
  weights?: number[]
  /** 動くドットだけ：960×640 のキャンバス上の、正解の形の輪郭 */
  outline?: [x: number, y: number][]
}
