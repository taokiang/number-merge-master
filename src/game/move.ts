import { RULES } from '../config/rules'
import {
  cloneBoard, compactBoard, countTiles, isBoardEmpty, placeBottomRow,
  shiftUpWithRow, topRowOccupied, type Board
} from '../core/board'
import { hasLegalMove, targetOf, type Direction } from '../core/input'
import { mergeColumns } from '../core/merge'
import { scorePairs } from '../core/score'
import { drawPreviewRow } from '../core/spawn'
import type { FailReason, GameState } from './state'

export interface RoundRecord {
  readonly round: number
  readonly pairs: readonly number[]
  readonly points: number
}

export interface MoveResult {
  readonly state: GameState
  readonly moveKind: 'merge' | 'shift'
  readonly rounds: readonly RoundRecord[]
  readonly gained: number
  readonly penaltyRows: 0 | 1
  readonly refillBlocked: boolean
  readonly emptyRefill: boolean
  readonly reorderGained: 0 | 1
  readonly topOccupied: boolean
  readonly failReason: FailReason | null
}

export type PreviewKind = 'merge' | 'add-row' | 'danger'

export interface MovePreview {
  readonly kind: PreviewKind
  readonly requiresConfirm: boolean
  readonly gained: number
  readonly rounds: readonly RoundRecord[]
  readonly wouldFail: FailReason | null
}

function updateMax(current: number, values: readonly number[]): number {
  let max = current
  for (const value of values) if (value > max) max = value
  return max
}

// 不修改传入 state：预判与提交共用同一套模拟。
function resolve(state: GameState, from: number, direction: Direction): MoveResult | null {
  if (state.failReason !== null) return null
  const target = targetOf(state.board, from, direction)
  if (!target) return null

  let board = cloneBoard(state.board)
  let random = state.random
  let maxNumber = state.maxNumber
  let count21 = state.count21
  const rounds: RoundRecord[] = []
  let gained = 0

  const fromRow = Math.floor(from / RULES.cols)
  const fromCol = from % RULES.cols
  const toRow = Math.floor(target.to / RULES.cols)
  const toCol = target.to % RULES.cols
  const sourceValue = board[fromRow]?.[fromCol] ?? 0

  // 从 startRound 起继续压实与纵向合成；补行后从 1 重新计轮。
  function runAuto(startRound: number): void {
    let current = board
    let roundNo = startRound
    for (;;) {
      current = compactBoard(current)
      const outcome = mergeColumns(current)
      if (outcome.pairs.length === 0) break
      if (countTiles(outcome.board) >= countTiles(current)) throw new Error('合成轮未减少方块数')
      roundNo += 1
      const points = scorePairs(outcome.pairs, roundNo)
      rounds.push({ round: roundNo, pairs: outcome.pairs, points })
      gained += points
      maxNumber = updateMax(maxNumber, outcome.results)
      count21 += outcome.collected21
      current = outcome.board
    }
    board = current
  }

  if (target.kind === 'merge') {
    board[fromRow]![fromCol] = 0
    const result = sourceValue + 1
    board[toRow]![toCol] = result
    const points = scorePairs([sourceValue], 1)
    rounds.push({ round: 1, pairs: [sourceValue], points })
    gained += points
    maxNumber = Math.max(maxNumber, result)
    if (result === RULES.maxTile) {
      board[toRow]![toCol] = 0
      count21 += 1
    }
    runAuto(1)
  } else {
    board[fromRow]![fromCol] = 0
    board[toRow]![toCol] = sourceValue
    runAuto(0)
  }

  let penaltyRows: 0 | 1 = 0
  let refillBlocked = false
  let emptyRefill = false
  let previewDraws = 0
  let preview: readonly number[] = state.preview

  if (isBoardEmpty(board)) {
    // 空盘保护：免费放入当前未消耗的预览行并刷新预览。
    const fill = state.preview.slice()
    board = placeBottomRow(fill)
    maxNumber = updateMax(maxNumber, fill)
    emptyRefill = true
    previewDraws = 1
  } else if (rounds.length === 0) {
    if (topRowOccupied(board)) {
      refillBlocked = true
    } else {
      board = shiftUpWithRow(board, state.preview)
      penaltyRows = 1
      runAuto(0)
      if (isBoardEmpty(board)) {
        // 两种补给连续出现：先生成下一行，再用它免费补给一次。
        emptyRefill = true
        previewDraws = 2
      } else {
        previewDraws = 1
      }
    }
  }

  if (previewDraws === 1) {
    const drawn = drawPreviewRow(random, maxNumber)
    random = drawn.state
    preview = drawn.row
  } else if (previewDraws === 2) {
    const first = drawPreviewRow(random, maxNumber)
    random = first.state
    const fill = first.row.slice()
    board = placeBottomRow(fill)
    maxNumber = updateMax(maxNumber, fill)
    const second = drawPreviewRow(random, maxNumber)
    random = second.state
    preview = second.row
  }

  let highestRound = 0
  for (const record of rounds) if (record.round > highestRound) highestRound = record.round

  let reorderTokens = state.reorderTokens
  let reorderGained: 0 | 1 = 0
  if (highestRound >= RULES.reorder.rewardRounds && reorderTokens < RULES.reorder.maxTokens) {
    reorderTokens = Math.min(RULES.reorder.maxTokens, reorderTokens + RULES.reorder.rewardPerStep)
    reorderGained = 1
  }

  const nextBoard: Board = board
  const topOccupied = topRowOccupied(nextBoard)
  let failReason: FailReason | null = null
  if (refillBlocked) failReason = 'refill-blocked'
  else if (!hasLegalMove(nextBoard)) failReason = 'no-moves'

  return {
    state: {
      ...state,
      random,
      board: nextBoard,
      preview,
      score: state.score + gained,
      steps: state.steps + 1,
      maxNumber,
      maxChain: Math.max(state.maxChain, highestRound),
      count21,
      reorderTokens,
      rowsAdded: state.rowsAdded + penaltyRows,
      failReason
    },
    moveKind: target.kind,
    rounds,
    gained,
    penaltyRows,
    refillBlocked,
    emptyRefill,
    reorderGained,
    topOccupied,
    failReason
  }
}

export function applyMove(state: GameState, from: number, direction: Direction): MoveResult | null {
  return resolve(state, from, direction)
}

// 预判分类（规则边界文档）：补行受阻或从安全变为顶行占用为 danger（会触顶，需确认）；
// 需要补行但安全完成为 add-row（将加一行，即使补行后连锁）；免补行的合成为 merge（可合成）。
export function previewMove(state: GameState, from: number, direction: Direction): MovePreview | null {
  const beforeSafe = !topRowOccupied(state.board)
  const result = resolve(state, from, direction)
  if (!result) return null
  let kind: PreviewKind
  if (result.refillBlocked) kind = 'danger'
  else if (result.penaltyRows === 0) kind = 'merge'
  else if (beforeSafe && result.topOccupied) kind = 'danger'
  else kind = 'add-row'
  return {
    kind,
    requiresConfirm: kind === 'danger',
    gained: result.gained,
    rounds: result.rounds,
    wouldFail: result.failReason
  }
}
