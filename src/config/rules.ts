// 首版规则参数集中在此，调整数值须同步 docs/rule-boundaries.md 与样例。
export const RULES_VERSION = '1.0.0'

export const RULES = {
  version: RULES_VERSION,
  rows: 7,
  cols: 5,
  maxTile: 21,
  highTile: 20,
  highMultiplier: 5,
  dragThreshold: 0.35,
  alarmMs: 20000,
  rescueRows: 2,
  reorder: {
    rewardRounds: 3,
    rewardPerStep: 1,
    maxTokens: 2
  },
  opening: {
    min: 1,
    max: 4
  }
} as const
