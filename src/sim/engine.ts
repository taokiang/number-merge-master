import { RULES } from '../config/rules'
import { topRowOccupied, type Board } from '../core/board'
import { legalMoves, type LegalMove } from '../core/input'
import { nextUint, seedRandom, type RandomState } from '../core/rng'
import { applyMove } from '../game/move'
import { rescueAccept, reorderInSession, submitMove, createSession, type Session } from '../game/session'
import { reorderPreview, type GameState } from '../game/state'

export type BotName = 'random' | 'greedy' | 'planner'
export type FailCategory = 'timeout' | 'refill-blocked' | 'no-moves' | 'capped' | 'unfinished'

export interface BotConfig {
  readonly name: string
  readonly bot: BotName
  readonly useReorder: boolean
}

export const DEFAULT_BOT_CONFIGS: readonly BotConfig[] = [
  { name: 'random', bot: 'random', useReorder: false },
  { name: 'greedy', bot: 'greedy', useReorder: false },
  { name: 'planner', bot: 'planner', useReorder: true },
  { name: 'planner-no-reorder', bot: 'planner', useReorder: false }
]

export interface Sample {
  readonly step: number
  readonly rowsAddedInWindow: number
  readonly mergeOpportunities: number
  readonly redZone: boolean
}

export interface GameMetrics {
  readonly seed: number
  readonly steps: number
  readonly capped: boolean
  readonly failReason: FailCategory
  readonly score: number
  readonly maxNumber: number
  readonly maxChain: number
  readonly rescueUsed: boolean
  readonly firstRedZoneStep: number | null
  readonly rowsAdded: number
  readonly reorderGained: number
  readonly reorderUsed: number
  readonly samples: readonly Sample[]
}

interface Chooser {
  nextInt(maxExclusive: number): number
}

function createChooser(seed: number): Chooser {
  let state: RandomState = seedRandom((seed ^ 0x9e3779b9) >>> 0)
  return {
    nextInt(maxExclusive: number): number {
      const next = nextUint(state)
      state = next.state
      return Math.floor(next.value / 4294967296 * maxExclusive)
    }
  }
}

type Action =
  | { readonly kind: 'move'; readonly move: LegalMove }
  | { readonly kind: 'reorder'; readonly first: number; readonly second: number }

type ScoreTuple = readonly [number, number, number, number]

function better(a: ScoreTuple, b: ScoreTuple): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i]! !== b[i]!) return a[i]! > b[i]!
  }
  return false
}

function maxColumnHeight(board: Board): number {
  let max = 0
  for (let c = 0; c < RULES.cols; c++) {
    let height = 0
    for (let r = 0; r < RULES.rows; r++) if ((board[r]?.[c] ?? 0) !== 0) height += 1
    if (height > max) max = height
  }
  return max
}

function totalPairs(rounds: readonly { readonly pairs: readonly number[] }[]): number {
  let count = 0
  for (const round of rounds) count += round.pairs.length
  return count
}

function pickBest<T>(candidates: readonly { action: T; tuple: ScoreTuple }[], chooser: Chooser): T | null {
  if (candidates.length === 0) return null
  let best: ScoreTuple = candidates[0]!.tuple
  for (const candidate of candidates) if (better(candidate.tuple, best)) best = candidate.tuple
  const tied = candidates.filter(candidate => {
    for (let i = 0; i < best.length; i++) if (candidate.tuple[i] !== best[i]) return false
    return true
  })
  return tied[chooser.nextInt(tied.length)]!.action
}

function chooseRandom(state: GameState, chooser: Chooser): Action | null {
  const moves = legalMoves(state.board)
  if (moves.length === 0) return null
  return { kind: 'move', move: moves[chooser.nextInt(moves.length)]! }
}

function chooseGreedy(state: GameState, chooser: Chooser): Action | null {
  const moves = legalMoves(state.board)
  if (moves.length === 0) return null
  let bestPairs = -1
  const candidates: LegalMove[] = []
  for (const move of moves) {
    const result = applyMove(state, move.from, move.direction)
    if (!result) continue
    const pairs = totalPairs(result.rounds)
    if (pairs > bestPairs) {
      bestPairs = pairs
      candidates.length = 0
      candidates.push(move)
    } else if (pairs === bestPairs) {
      candidates.push(move)
    }
  }
  if (candidates.length === 0) return { kind: 'move', move: moves[chooser.nextInt(moves.length)]! }
  return { kind: 'move', move: candidates[chooser.nextInt(candidates.length)]! }
}

// 规划型：在可见下一行范围内比较两步（避免失败、清空顶行、降低最高列、提高得分）。
// 第一手为补行时，把新抽到的预览替换为当前可见预览后再评估第二手，避免读取未来预览。
function choosePlanner(state: GameState, chooser: Chooser, useReorder: boolean): Action | null {
  const moves = legalMoves(state.board)
  const candidates: { action: Action; tuple: ScoreTuple }[] = []
  const baseScore = state.score

  for (const move of moves) {
    const first = applyMove(state, move.from, move.direction)
    if (!first) continue
    let bestTuple: ScoreTuple | null = null
    if (first.failReason !== null) {
      bestTuple = [0, 0, -maxColumnHeight(first.state.board), first.gained]
    } else {
      const secondBase: GameState = first.penaltyRows > 0 || first.emptyRefill
        ? { ...first.state, preview: state.preview }
        : first.state
      const secondMoves = legalMoves(secondBase.board)
      for (const move2 of secondMoves) {
        const second = applyMove(secondBase, move2.from, move2.direction)
        if (!second) continue
        const tuple: ScoreTuple = [
          second.failReason === null ? 1 : 0,
          topRowOccupied(second.state.board) ? 0 : 1,
          -maxColumnHeight(second.state.board),
          first.gained + second.gained
        ]
        if (!bestTuple || better(tuple, bestTuple)) bestTuple = tuple
      }
      if (!bestTuple) bestTuple = [1, topRowOccupied(first.state.board) ? 0 : 1, -maxColumnHeight(first.state.board), first.gained]
    }
    candidates.push({ action: { kind: 'move', move }, tuple: bestTuple })
  }

  if (useReorder && state.reorderTokens > 0) {
    const preview = state.preview
    for (let i = 0; i < preview.length; i++) {
      for (let j = i + 1; j < preview.length; j++) {
        if (preview[i] === preview[j]) continue
        const reordered = reorderPreview(state, i, j)
        if (!reordered.swapped) continue
        let bestTuple: ScoreTuple | null = null
        for (const move of legalMoves(reordered.state.board)) {
          const result = applyMove(reordered.state, move.from, move.direction)
          if (!result) continue
          const tuple: ScoreTuple = [
            result.failReason === null ? 1 : 0,
            topRowOccupied(result.state.board) ? 0 : 1,
            -maxColumnHeight(result.state.board),
            result.gained
          ]
          if (!bestTuple || better(tuple, bestTuple)) bestTuple = tuple
        }
        if (bestTuple) candidates.push({ action: { kind: 'reorder', first: i, second: j }, tuple: bestTuple })
      }
    }
  }
  // baseScore 仅用于说明评估的是增量得分，避免未使用变量告警
  void baseScore
  return pickBest(candidates, chooser)
}

function chooseAction(state: GameState, bot: BotName, useReorder: boolean, chooser: Chooser): Action | null {
  if (bot === 'random') return chooseRandom(state, chooser)
  if (bot === 'greedy') return chooseGreedy(state, chooser)
  return choosePlanner(state, chooser, useReorder)
}

export interface RunOptions {
  readonly seed: number
  readonly bot: BotName
  readonly useReorder: boolean
  readonly thinkMs: number
  readonly maxSteps: number
}

// 固定思考时间与首次失败必救援；行为与真实对局共用 session/submitMove/rescueAccept/reorderInSession。
export function runGame(options: RunOptions): GameMetrics {
  const { seed, bot, useReorder, thinkMs, maxSteps } = options
  const chooser = createChooser(seed)
  let session: Session = createSession(seed, 0, 0)
  let now = 0
  let firstRedZoneStep: number | null = null
  let lastSampleStep = 0
  let lastRowsAdded = 0
  let reorderGained = 0
  let reorderUsed = 0
  const samples: Sample[] = []

  for (let guard = 0; guard < maxSteps * 4 + 100 && session.game.steps < maxSteps; guard++) {
    if (session.phase === 'rescue') {
      now += thinkMs
      session = rescueAccept(session, now)
      continue
    }
    if (session.phase !== 'playing') break
    const before = session
    const action = chooseAction(session.game, bot, useReorder, chooser)
    if (!action) break
    now += thinkMs
    if (action.kind === 'reorder') {
      const outcome = reorderInSession(session, action.first, action.second, now)
      session = outcome.session
      if (outcome.applied) reorderUsed += 1
    } else {
      session = submitMove(session, action.move.from, action.move.direction, now)
      if (session.game.reorderTokens > before.game.reorderTokens) {
        reorderGained += session.game.reorderTokens - before.game.reorderTokens
      }
      const steps = session.game.steps
      if (steps > lastSampleStep && steps % 10 === 0) {
        samples.push({
          step: steps,
          rowsAddedInWindow: session.game.rowsAdded - lastRowsAdded,
          mergeOpportunities: legalMoves(session.game.board).filter(m => m.kind === 'merge').length,
          redZone: topRowOccupied(session.game.board)
        })
        lastRowsAdded = session.game.rowsAdded
        lastSampleStep = steps
      }
    }
    if (session.alarm.active && firstRedZoneStep === null) firstRedZoneStep = session.game.steps
    if (session.phase === 'settled') break
  }

  const capped = session.phase === 'playing' && session.game.steps >= maxSteps
  const failReason: FailCategory = capped
    ? 'capped'
    : session.game.failReason ?? (session.phase === 'settled' ? 'unfinished' : 'unfinished')
  return {
    seed,
    steps: session.game.steps,
    capped,
    failReason,
    score: session.game.score,
    maxNumber: session.game.maxNumber,
    maxChain: session.game.maxChain,
    rescueUsed: session.rescueUsed,
    firstRedZoneStep,
    rowsAdded: session.game.rowsAdded,
    reorderGained,
    reorderUsed,
    samples
  }
}

export interface BotSummary {
  readonly name: string
  readonly seeds: number
  readonly completed: number
  readonly capped: number
  readonly medianSteps: number
  readonly medianCompletedSteps: number | null
  readonly medianFirstRedZoneStep: number | null
  readonly redZoneReached: number
  readonly avgRowsAddedPer10: number
  readonly avgMergeOpportunitiesPer10: number
  readonly redZoneSampleRate: number
  readonly failReasons: Readonly<Record<FailCategory, number>>
  readonly avgScore: number
  readonly medianScore: number
  readonly avgMaxNumber: number
  readonly maxNumberMax: number
  readonly rescueRate: number
  readonly reorderGainGames: number
  readonly reorderUseRate: number
  readonly sampleCount: number
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function summarize(name: string, games: readonly GameMetrics[]): BotSummary {
  const seeds = games.length
  const completed = games.filter(game => !game.capped).length
  const failReasons: Record<FailCategory, number> = { timeout: 0, 'refill-blocked': 0, 'no-moves': 0, capped: 0, unfinished: 0 }
  for (const game of games) failReasons[game.failReason] += 1
  const redZoneSteps = games.map(game => game.firstRedZoneStep).filter((value): value is number => value !== null)
  const samples: Sample[] = []
  for (const game of games) for (const sample of game.samples) samples.push(sample)
  const sampleCount = samples.length
  const reorderGainGames = games.filter(game => game.reorderGained > 0).length
  const reorderUseGames = games.filter(game => game.reorderUsed > 0).length
  const steps = games.map(game => game.steps)
  const completedSteps = games.filter(game => !game.capped).map(game => game.steps)
  let rowsAddedInWindows = 0
  let mergeOpportunities = 0
  let redZoneSamples = 0
  for (const sample of samples) {
    rowsAddedInWindows += sample.rowsAddedInWindow
    mergeOpportunities += sample.mergeOpportunities
    if (sample.redZone) redZoneSamples += 1
  }
  return {
    name,
    seeds,
    completed,
    capped: seeds - completed,
    medianSteps: median(steps) ?? 0,
    medianCompletedSteps: median(completedSteps),
    medianFirstRedZoneStep: median(redZoneSteps),
    redZoneReached: redZoneSteps.length,
    avgRowsAddedPer10: sampleCount === 0 ? 0 : round(rowsAddedInWindows / sampleCount),
    avgMergeOpportunitiesPer10: sampleCount === 0 ? 0 : round(mergeOpportunities / sampleCount),
    redZoneSampleRate: sampleCount === 0 ? 0 : round(redZoneSamples / sampleCount, 3),
    failReasons,
    avgScore: seeds === 0 ? 0 : round(games.reduce((sum, g) => sum + g.score, 0) / seeds),
    medianScore: median(games.map(g => g.score)) ?? 0,
    avgMaxNumber: seeds === 0 ? 0 : round(games.reduce((sum, g) => sum + g.maxNumber, 0) / seeds),
    maxNumberMax: seeds === 0 ? 0 : Math.max(...games.map(g => g.maxNumber)),
    rescueRate: seeds === 0 ? 0 : round(games.filter(g => g.rescueUsed).length / seeds, 3),
    reorderGainGames,
    reorderUseRate: reorderGainGames === 0 ? 0 : round(reorderUseGames / reorderGainGames, 3),
    sampleCount
  }
}
