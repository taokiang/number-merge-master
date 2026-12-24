import { RULES } from '../config/rules'

// 每对得分 = 合成前单块数字 × 当前轮数 × 高数倍率（20 合成 21 时 ×5）。
export function scorePair(value: number, round: number): number {
  const multiplier = value === RULES.highTile ? RULES.highMultiplier : 1
  return value * round * multiplier
}

export function scorePairs(pairs: readonly number[], round: number): number {
  let total = 0
  for (const value of pairs) total += scorePair(value, round)
  return total
}
