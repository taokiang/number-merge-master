import { RULES } from '../config/rules'
import type { Board } from './board'

export type Direction = 'up' | 'down' | 'left' | 'right'
export type MoveKind = 'merge' | 'shift'

export interface MoveTarget {
  readonly to: number
  readonly kind: MoveKind
}

export interface LegalMove {
  readonly from: number
  readonly to: number
  readonly direction: Direction
  readonly kind: MoveKind
}

const OFFSETS: Record<Direction, readonly [number, number]> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1]
}

export const DIRECTIONS: readonly Direction[] = ['up', 'right', 'down', 'left']

// 严格超过格宽 35% 才选主轴方向；横纵位移相等不选。
export function directionFromDrag(dx: number, dy: number, cellSize: number): Direction | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(cellSize) || cellSize <= 0) return null
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (Math.max(ax, ay) <= cellSize * RULES.dragThreshold) return null
  if (ax === ay) return null
  if (ax > ay) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

// from 为 row * cols + col。相邻同数可合成（四向）；相邻空格只能左右移入。
export function targetOf(board: Board, from: number, direction: Direction): MoveTarget | null {
  const total = RULES.cols * RULES.rows
  if (!Number.isInteger(from) || from < 0 || from >= total) return null
  const row = Math.floor(from / RULES.cols)
  const col = from % RULES.cols
  const [dr, dc] = OFFSETS[direction]
  const nextRow = row + dr
  const nextCol = col + dc
  if (nextRow < 0 || nextRow >= RULES.rows || nextCol < 0 || nextCol >= RULES.cols) return null
  const source = board[row]?.[col] ?? 0
  if (source === 0) return null
  const destination = board[nextRow]?.[nextCol] ?? 0
  if (destination === source) return { to: nextRow * RULES.cols + nextCol, kind: 'merge' }
  if ((direction === 'left' || direction === 'right') && destination === 0) {
    return { to: nextRow * RULES.cols + nextCol, kind: 'shift' }
  }
  return null
}

export function legalMoves(board: Board): LegalMove[] {
  const moves: LegalMove[] = []
  for (let from = 0; from < RULES.cols * RULES.rows; from++) {
    for (const direction of DIRECTIONS) {
      const target = targetOf(board, from, direction)
      if (target) moves.push({ from, to: target.to, direction, kind: target.kind })
    }
  }
  return moves
}

export function hasLegalMove(board: Board): boolean {
  for (let from = 0; from < RULES.cols * RULES.rows; from++) {
    for (const direction of DIRECTIONS) {
      if (targetOf(board, from, direction)) return true
    }
  }
  return false
}
