import { RULES } from '../config/rules'
import { emptyBoard, type Board } from './board'

export interface MergeOutcome {
  readonly board: number[][]
  // 同轮各对合成前的数字，按列从左到右、列内从下到上排列。
  readonly pairs: number[]
  // 与 pairs 对应的合成结果，含被收走的 21。
  readonly results: number[]
  readonly collected21: number
}

// 输入须已向下压实。每列从下往上配对，每块本轮只用一次，结果落在较低格；各列同时结算。
export function mergeColumns(board: Board): MergeOutcome {
  const out = emptyBoard()
  const pairs: number[] = []
  const results: number[] = []
  let collected21 = 0

  for (let col = 0; col < RULES.cols; col++) {
    const values: number[] = []
    for (let row = RULES.rows - 1; row >= 0; row--) {
      const value = board[row]?.[col] ?? 0
      if (value !== 0) values.push(value)
    }
    const merged: number[] = []
    for (let i = 0; i < values.length;) {
      const value = values[i]!
      if (i + 1 < values.length && values[i + 1] === value) {
        const result = value + 1
        pairs.push(value)
        results.push(result)
        if (result === RULES.maxTile) collected21 += 1
        else merged.push(result)
        i += 2
      } else {
        merged.push(value)
        i += 1
      }
    }
    for (let k = 0; k < merged.length; k++) {
      out[RULES.rows - 1 - k]![col] = merged[k]!
    }
  }

  return { board: out, pairs, results, collected21 }
}
