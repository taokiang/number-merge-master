// 固定种子的确定性随机源。状态可序列化，预判只读不改。
export const RNG_ALGORITHM = 'xorshift32-v1' as const

export interface RandomState {
  readonly algorithm: typeof RNG_ALGORITHM
  readonly state: number
}

const ZERO_SEED_FALLBACK = 0x6d2b79f5

export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) throw new Error('随机种子必须是有限数字')
  const value = Math.trunc(seed) >>> 0
  return value === 0 ? ZERO_SEED_FALLBACK : value
}

export function seedRandom(seed: number): RandomState {
  return { algorithm: RNG_ALGORITHM, state: normalizeSeed(seed) }
}

export function nextUint(random: RandomState): { state: RandomState; value: number } {
  let x = random.state | 0
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  x >>>= 0
  return { state: { algorithm: RNG_ALGORITHM, state: x }, value: x }
}

export function randomInt(random: RandomState, min: number, max: number): { state: RandomState; value: number } {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new Error('randomInt 范围无效: ' + min + '..' + max)
  }
  const { state, value } = nextUint(random)
  const span = max - min + 1
  return { state, value: min + Math.floor((value / 0x100000000) * span) }
}
