import { RULES } from '../config/rules'

// 行从上到下 0..6（对应第 1..7 行），列 0..4（对应 A..E），0 为空格。
export type Board = readonly (readonly number[])[]

export function emptyBoard(): number[][] {
  return Array.from({ length: RULES.rows }, () => Array<number>(RULES.cols).fill(0))
}

export function cloneBoard(board: Board): number[][] {
  return board.map(row => Array.from(row))
}

// 所有列向底部压实，保持原有上下顺序。
export function compactBoard(board: Board): number[][] {
  const out = emptyBoard()
  for (let col = 0; col < RULES.cols; col++) {
    let write = RULES.rows - 1
    for (let row = RULES.rows - 1; row >= 0; row--) {
      const value = board[row]?.[col] ?? 0
      if (value !== 0) {
        out[write]![col] = value
        write -= 1
      }
    }
  }
  return out
}

export function placeBottomRow(row: readonly number[]): number[][] {
  const out = emptyBoard()
  out[RULES.rows - 1] = Array.from(row)
  return out
}

// 全盘上移一行，最底行为传入的新行（调用前须保证顶行为空）。
export function shiftUpWithRow(board: Board, row: readonly number[]): number[][] {
  const out = emptyBoard()
  for (let r = 0; r < RULES.rows - 1; r++) {
    for (let c = 0; c < RULES.cols; c++) {
      out[r]![c] = board[r + 1]?.[c] ?? 0
    }
  }
  out[RULES.rows - 1] = Array.from(row)
  return out
}

export function topRowOccupied(board: Board): boolean {
  return (board[0] ?? []).some(value => value !== 0)
}

export function isBoardEmpty(board: Board): boolean {
  return board.every(row => row.every(value => value === 0))
}

export function countTiles(board: Board): number {
  let count = 0
  for (const row of board) {
    for (const value of row) {
      if (value !== 0) count += 1
    }
  }
  return count
}

export function boardMax(board: Board): number {
  let max = 0
  for (const row of board) {
    for (const value of row) {
      if (value > max) max = value
    }
  }
  return max
}
