import { RULES } from '../config/rules'
import { boardMax, emptyBoard, type Board } from '../core/board'
import { drawPreviewRow } from '../core/spawn'
import { normalizeSeed, seedRandom, type RandomState } from '../core/rng'
import { generateOpening } from './opening'

export type FailReason = 'refill-blocked' | 'no-moves' | 'timeout'

export interface GameState {
  readonly rulesVersion: string
  readonly seed: number
  readonly random: RandomState
  readonly board: Board
  readonly preview: readonly number[]
  readonly score: number
  readonly steps: number
  // 本局曾出现的最大数字（含已收走的 21）；查权重时再按下限 4 取档。
  readonly maxNumber: number
  readonly maxChain: number
  readonly count21: number
  readonly reorderTokens: number
  readonly rowsAdded: number
  readonly failReason: FailReason | null
}

export function createNewGame(seed: number): GameState {
  const random = seedRandom(seed)
  const opening = generateOpening(random)
  const maxNumber = boardMax(opening.board)
  const drawn = drawPreviewRow(opening.random, maxNumber)
  return {
    rulesVersion: RULES.version,
    seed: normalizeSeed(seed),
    random: drawn.state,
    board: opening.board,
    preview: drawn.row,
    score: 0,
    steps: 0,
    maxNumber,
    maxChain: 0,
    count21: 0,
    reorderTokens: 0,
    rowsAdded: 0,
    failReason: null
  }
}

export function tutorialBoard(): number[][] {
  const rows = emptyBoard()
  rows[5] = [0, 4, 0, 0, 0]
  rows[6] = [3, 3, 2, 0, 1]
  return rows
}

export const TUTORIAL_PREVIEW: readonly number[] = [1, 1, 3, 2, 4]

export function createTutorialGame(seed = 1): GameState {
  const board = tutorialBoard()
  return {
    rulesVersion: RULES.version,
    seed: normalizeSeed(seed),
    random: seedRandom(seed),
    board,
    preview: [...TUTORIAL_PREVIEW],
    score: 0,
    steps: 0,
    maxNumber: boardMax(board),
    maxChain: 0,
    count21: 0,
    reorderTokens: 0,
    rowsAdded: 0,
    failReason: null
  }
}

export type ReorderReason = 'ok' | 'no-tokens' | 'same-position' | 'same-value' | 'invalid'

export interface ReorderResult {
  readonly state: GameState
  readonly swapped: boolean
  readonly spent: 0 | 1
  readonly reason: ReorderReason
}

// 调序只交换预览中两个不同的数并扣 1 次；同格取消、同数不扣，不计步也不抽数。
export function reorderPreview(state: GameState, first: number, second: number): ReorderResult {
  const length = state.preview.length
  if (!Number.isInteger(first) || !Number.isInteger(second) ||
    first < 0 || second < 0 || first >= length || second >= length) {
    return { state, swapped: false, spent: 0, reason: 'invalid' }
  }
  if (first === second) return { state, swapped: false, spent: 0, reason: 'same-position' }
  if (state.reorderTokens <= 0) return { state, swapped: false, spent: 0, reason: 'no-tokens' }
  const a = state.preview[first]!
  const b = state.preview[second]!
  if (a === b) return { state, swapped: false, spent: 0, reason: 'same-value' }
  const preview = [...state.preview]
  preview[first] = b
  preview[second] = a
  return {
    state: { ...state, preview, reorderTokens: state.reorderTokens - 1 },
    swapped: true,
    spent: 1,
    reason: 'ok'
  }
}
