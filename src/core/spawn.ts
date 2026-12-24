import { RULES } from '../config/rules'
import { randomInt, type RandomState } from './rng'

export interface WeightSegment {
  readonly min: number
  readonly max: number
  readonly percent: number
}

export interface WeightedValue {
  readonly value: number
  readonly percent: number
}

// 策划第 5 节四档权重；M 含已收走的 21，最低按 4 查表。
export function effectiveM(m: number): number {
  return Math.max(4, Math.min(21, Math.trunc(m)))
}

export function previewSegments(m: number): readonly WeightSegment[] {
  const v = effectiveM(m)
  if (v <= 6) {
    return [
      { min: 1, max: 2, percent: 50 },
      { min: 3, max: 3, percent: 30 },
      { min: 4, max: 4, percent: 20 }
    ]
  }
  if (v <= 10) {
    return [
      { min: v - 6, max: v - 5, percent: 30 },
      { min: v - 4, max: v - 3, percent: 50 },
      { min: v - 2, max: v - 2, percent: 20 }
    ]
  }
  if (v <= 15) {
    return [
      { min: v - 8, max: v - 6, percent: 30 },
      { min: v - 5, max: v - 4, percent: 45 },
      { min: v - 3, max: v - 2, percent: 25 }
    ]
  }
  return [
    { min: v - 10, max: v - 7, percent: 35 },
    { min: v - 6, max: v - 5, percent: 45 },
    { min: v - 4, max: v - 3, percent: 20 }
  ]
}

// 返回每个候选数字的整数百分比概率；组内等概率。
export function previewProbabilities(m: number): WeightedValue[] {
  const result: WeightedValue[] = []
  for (const segment of previewSegments(m)) {
    const count = segment.max - segment.min + 1
    const percent = segment.percent / count
    for (let value = segment.min; value <= segment.max; value++) {
      result.push({ value, percent })
    }
  }
  return result
}

export function drawTile(random: RandomState, segments: readonly WeightSegment[]): { state: RandomState; value: number } {
  const roll = randomInt(random, 1, 100)
  let accumulated = 0
  let chosen: WeightSegment | undefined
  for (const segment of segments) {
    accumulated += segment.percent
    if (roll.value <= accumulated) {
      chosen = segment
      break
    }
  }
  if (!chosen) throw new Error('出数权重不完整')
  return randomInt(roll.state, chosen.min, chosen.max)
}

export function drawPreviewRow(random: RandomState, m: number): { row: number[]; state: RandomState } {
  const segments = previewSegments(m)
  let state = random
  const row: number[] = []
  for (let col = 0; col < RULES.cols; col++) {
    const drawn = drawTile(state, segments)
    row.push(drawn.value)
    state = drawn.state
  }
  return { row, state }
}
