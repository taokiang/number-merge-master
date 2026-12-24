import { RULES } from '../config/rules'
import { emptyBoard } from '../core/board'
import { randomInt, type RandomState } from '../core/rng'

export interface OpeningResult {
  readonly board: number[][]
  readonly random: RandomState
}

// 策划第 5 节普通开局：先底行后第 6 行，同列上下不同；第 6 行无横向同数对时修正 A6、B6。
export function generateOpening(random: RandomState): OpeningResult {
  const { min, max } = RULES.opening
  let state = random

  const bottom: number[] = []
  for (let col = 0; col < RULES.cols; col++) {
    const drawn = randomInt(state, min, max)
    bottom.push(drawn.value)
    state = drawn.state
  }

  const above: number[] = []
  for (let col = 0; col < RULES.cols; col++) {
    const candidates: number[] = []
    for (let value = min; value <= max; value++) {
      if (value !== bottom[col]) candidates.push(value)
    }
    const drawn = randomInt(state, 0, candidates.length - 1)
    above.push(candidates[drawn.value]!)
    state = drawn.state
  }

  let hasPair = false
  for (let col = 1; col < RULES.cols; col++) {
    if (above[col] === above[col - 1]) {
      hasPair = true
      break
    }
  }
  if (!hasPair) {
    const candidates: number[] = []
    for (let value = min; value <= max; value++) {
      if (value !== bottom[0] && value !== bottom[1]) candidates.push(value)
    }
    const drawn = randomInt(state, 0, candidates.length - 1)
    const value = candidates[drawn.value]!
    above[0] = value
    above[1] = value
    state = drawn.state
  }

  const board = emptyBoard()
  board[RULES.rows - 2] = above
  board[RULES.rows - 1] = bottom
  return { board, random: state }
}
