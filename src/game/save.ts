import { RULES } from '../config/rules'
import { RNG_ALGORITHM } from '../core/rng'
import type { Session, SessionPhase } from './session'
import type { TutorialStep } from './tutorial'
import type { FailReason, GameState } from './state'

export const SAVE_FORMAT = 1
export const SAVE_KEYS = {
  A: 'nmm.save.A',
  B: 'nmm.save.B',
  preferences: 'nmm.prefs',
  records: 'nmm.records'
} as const

export interface StorageLike {
  get(key: string): string | null
  set(key: string, value: string): void
}

export type SavedPhase = 'playing' | 'rescue' | 'settled'
export type RestorePage = 'game' | 'rescue' | 'results'

export interface Snapshot {
  readonly formatVersion: number
  readonly rulesVersion: string
  readonly params: string
  readonly gameId: string
  readonly seq: number
  readonly savedAt: number
  readonly restorePage: RestorePage
  readonly tutorialProgress: number
  readonly board: number[][]
  readonly preview: number[]
  readonly random: { readonly algorithm: string; readonly state: number }
  readonly seed: number
  readonly score: number
  readonly steps: number
  readonly maxNumber: number
  readonly maxChain: number
  readonly count21: number
  readonly reorderTokens: number
  readonly rowsAdded: number
  readonly failReason: FailReason | null
  readonly rescueUsed: boolean
  readonly bestScore: number
  readonly alarmActive: boolean
  readonly alarmRemainingMs: number
  readonly phase: SavedPhase
  readonly checksum: string
}

function fnv1a(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export const RULES_SUMMARY = fnv1a(JSON.stringify(RULES))

function pageOf(phase: SavedPhase): RestorePage {
  return phase === 'rescue' ? 'rescue' : phase === 'settled' ? 'results' : 'game'
}

type Payload = Omit<Snapshot, 'checksum'>

export function serializeSession(session: Session, meta: { gameId: string; seq: number; savedAt: number; tutorialProgress?: number }): Snapshot {
  const phase: SavedPhase = session.phase === 'confirm' ? 'playing' : session.phase
  const playing = phase === 'playing'
  const payload: Payload = {
    formatVersion: SAVE_FORMAT,
    rulesVersion: RULES.version,
    params: RULES_SUMMARY,
    gameId: meta.gameId,
    seq: meta.seq,
    savedAt: meta.savedAt,
    restorePage: pageOf(phase),
    tutorialProgress: meta.tutorialProgress ?? session.tutorialStep,
    board: session.game.board.map(row => Array.from(row)),
    preview: Array.from(session.game.preview),
    random: { algorithm: session.game.random.algorithm, state: session.game.random.state },
    seed: session.game.seed,
    score: session.game.score,
    steps: session.game.steps,
    maxNumber: session.game.maxNumber,
    maxChain: session.game.maxChain,
    count21: session.game.count21,
    reorderTokens: session.game.reorderTokens,
    rowsAdded: session.game.rowsAdded,
    failReason: session.game.failReason,
    rescueUsed: session.rescueUsed,
    bestScore: session.bestScore,
    alarmActive: playing && session.alarm.active,
    alarmRemainingMs: playing && session.alarm.active ? Math.max(0, Math.round(session.alarm.remainingMs)) : 0,
    phase
  }
  return { ...payload, checksum: fnv1a(JSON.stringify(payload)) }
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

const FAIL_REASONS: readonly string[] = ['refill-blocked', 'no-moves', 'timeout']

export type SnapshotCheck =
  | { readonly status: 'ok'; readonly snapshot: Snapshot }
  | { readonly status: 'incompatible' | 'corrupt' }

function checkSnapshot(value: unknown): SnapshotCheck {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { status: 'corrupt' }
  const record = value as Record<string, unknown>
  if (typeof record.formatVersion !== 'number') return { status: 'corrupt' }
  if (record.formatVersion !== SAVE_FORMAT || record.rulesVersion !== RULES.version || record.params !== RULES_SUMMARY) {
    return { status: 'incompatible' }
  }
  if (typeof record.checksum !== 'string') return { status: 'corrupt' }
  const { checksum, ...rest } = record
  if (fnv1a(JSON.stringify(rest)) !== checksum) return { status: 'corrupt' }

  const board = record.board
  if (!Array.isArray(board) || board.length !== RULES.rows) return { status: 'corrupt' }
  for (const row of board) {
    if (!Array.isArray(row) || row.length !== RULES.cols) return { status: 'corrupt' }
    for (const cell of row) if (!isInt(cell, 0, RULES.maxTile)) return { status: 'corrupt' }
  }
  const preview = record.preview
  if (!Array.isArray(preview) || preview.length !== RULES.cols) return { status: 'corrupt' }
  for (const value of preview) if (!isInt(value, 1, RULES.maxTile)) return { status: 'corrupt' }

  const random = record.random
  if (!random || typeof random !== 'object') return { status: 'corrupt' }
  const randomRecord = random as Record<string, unknown>
  if (randomRecord.algorithm !== RNG_ALGORITHM || !isInt(randomRecord.state, 1, 0xffffffff)) return { status: 'corrupt' }

  const phase = record.phase
  if (phase !== 'playing' && phase !== 'rescue' && phase !== 'settled') return { status: 'corrupt' }
  if (record.restorePage !== pageOf(phase)) return { status: 'corrupt' }
  if (!isInt(record.seed, 1, 0xffffffff)) return { status: 'corrupt' }
  if (!isInt(record.seq, 0, Number.MAX_SAFE_INTEGER) || typeof record.savedAt !== 'number' || !Number.isFinite(record.savedAt)) {
    return { status: 'corrupt' }
  }
  if (typeof record.gameId !== 'string' || record.gameId.length === 0) return { status: 'corrupt' }
  if (!isInt(record.score, 0, Number.MAX_SAFE_INTEGER) || !isInt(record.steps, 0, Number.MAX_SAFE_INTEGER)) return { status: 'corrupt' }
  if (!isInt(record.maxNumber, 0, RULES.maxTile) || !isInt(record.maxChain, 0, 99) || !isInt(record.count21, 0, Number.MAX_SAFE_INTEGER)) {
    return { status: 'corrupt' }
  }
  if (!isInt(record.reorderTokens, 0, RULES.reorder.maxTokens) || !isInt(record.rowsAdded, 0, Number.MAX_SAFE_INTEGER)) return { status: 'corrupt' }
  if (record.failReason !== null && !FAIL_REASONS.includes(record.failReason as string)) return { status: 'corrupt' }
  if (typeof record.rescueUsed !== 'boolean' || typeof record.alarmActive !== 'boolean') return { status: 'corrupt' }
  if (!isInt(record.bestScore, 0, Number.MAX_SAFE_INTEGER) || !isInt(record.tutorialProgress, 0, 4)) return { status: 'corrupt' }
  if (!isInt(record.alarmRemainingMs, 0, RULES.alarmMs)) return { status: 'corrupt' }
  return { status: 'ok', snapshot: value as Snapshot }
}

function parseRaw(raw: string): SnapshotCheck {
  let value: unknown
  try { value = JSON.parse(raw) } catch { return { status: 'corrupt' } }
  return checkSnapshot(value)
}

function readRaw(storage: StorageLike, key: string): string | null {
  try { return storage.get(key) } catch { return null }
}

export type SaveResult = { readonly ok: boolean; readonly slot: 'A' | 'B'; readonly snapshot: Snapshot }

// A、B 两份快照轮流写较旧一份：缺失或无效的槽优先，其次 seq 较小者。
export function saveProgress(storage: StorageLike, session: Session, meta: { gameId: string; savedAt: number }): SaveResult {
  const rawA = readRaw(storage, SAVE_KEYS.A)
  const rawB = readRaw(storage, SAVE_KEYS.B)
  const checkA = rawA ? parseRaw(rawA) : null
  const checkB = rawB ? parseRaw(rawB) : null
  const seqA = checkA?.status === 'ok' ? checkA.snapshot.seq : -1
  const seqB = checkB?.status === 'ok' ? checkB.snapshot.seq : -1
  const slot: 'A' | 'B' = seqA <= seqB ? 'A' : 'B'
  const snapshot = serializeSession(session, {
    gameId: meta.gameId,
    seq: Math.max(seqA, seqB, 0) + 1,
    savedAt: meta.savedAt
  })
  try {
    storage.set(SAVE_KEYS[slot], JSON.stringify(snapshot))
    return { ok: true, slot, snapshot }
  } catch {
    return { ok: false, slot, snapshot }
  }
}

export type ProgressStatus = 'none' | 'ok' | 'incompatible' | 'corrupt'

export interface ProgressResult {
  readonly status: ProgressStatus
  readonly snapshot: Snapshot | null
  readonly slot: 'A' | 'B' | null
}

// 读两份快照，选最新有效一份；版本不兼容只报告，不删除原记录。
export function loadProgress(storage: StorageLike): ProgressResult {
  const entries = (['A', 'B'] as const).map(slot => {
    const raw = readRaw(storage, SAVE_KEYS[slot])
    return { slot, raw, result: raw ? parseRaw(raw) : null }
  })
  const valid = entries
    .filter(entry => entry.result?.status === 'ok')
    .map(entry => ({ slot: entry.slot, snapshot: (entry.result as { status: 'ok'; snapshot: Snapshot }).snapshot }))
  if (valid.length > 0) {
    valid.sort((a, b) => b.snapshot.seq - a.snapshot.seq || b.snapshot.savedAt - a.snapshot.savedAt)
    return { status: 'ok', snapshot: valid[0]!.snapshot, slot: valid[0]!.slot }
  }
  if (entries.some(entry => entry.result?.status === 'incompatible')) return { status: 'incompatible', snapshot: null, slot: null }
  if (entries.some(entry => entry.result?.status === 'corrupt')) return { status: 'corrupt', snapshot: null, slot: null }
  return { status: 'none', snapshot: null, slot: null }
}

export function deserializeSession(snapshot: Snapshot, now: number): Session {
  const phase: SessionPhase = snapshot.phase
  const alarmActive = snapshot.alarmActive && phase === 'playing'
  const game: GameState = {
    rulesVersion: snapshot.rulesVersion,
    seed: snapshot.seed,
    random: { algorithm: RNG_ALGORITHM, state: snapshot.random.state },
    board: snapshot.board.map(row => Array.from(row)),
    preview: Array.from(snapshot.preview),
    score: snapshot.score,
    steps: snapshot.steps,
    maxNumber: snapshot.maxNumber,
    maxChain: snapshot.maxChain,
    count21: snapshot.count21,
    reorderTokens: snapshot.reorderTokens,
    rowsAdded: snapshot.rowsAdded,
    failReason: snapshot.failReason
  }
  const tutorialStep: TutorialStep = phase === 'playing' && snapshot.tutorialProgress >= 1 && snapshot.tutorialProgress <= 4
    ? snapshot.tutorialProgress as TutorialStep
    : 0
  return {
    game,
    phase,
    pending: null,
    rescueUsed: snapshot.rescueUsed,
    bestScore: snapshot.bestScore,
    alarm: { active: alarmActive, remainingMs: alarmActive ? snapshot.alarmRemainingMs : 0, at: now },
    hidden: false,
    paused: false,
    resumeWaiting: alarmActive,
    tutorialStep,
    alarmHintShown: alarmActive && snapshot.alarmRemainingMs <= RULES.alarmMs - 5000
  }
}

export interface Preferences {
  readonly soundOn: boolean
  readonly musicOn: boolean
  readonly vibrationOn: boolean
  readonly reduceMotion: boolean
}

export const DEFAULT_PREFERENCES: Preferences = { soundOn: true, musicOn: false, vibrationOn: false, reduceMotion: false }

export function loadPreferences(storage: StorageLike): Preferences {
  const raw = readRaw(storage, SAVE_KEYS.preferences)
  if (!raw) return DEFAULT_PREFERENCES
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    if (!data || typeof data !== 'object') return DEFAULT_PREFERENCES
    return {
      soundOn: typeof data.soundOn === 'boolean' ? data.soundOn : DEFAULT_PREFERENCES.soundOn,
      musicOn: typeof data.musicOn === 'boolean' ? data.musicOn : DEFAULT_PREFERENCES.musicOn,
      vibrationOn: typeof data.vibrationOn === 'boolean' ? data.vibrationOn : DEFAULT_PREFERENCES.vibrationOn,
      reduceMotion: typeof data.reduceMotion === 'boolean' ? data.reduceMotion : DEFAULT_PREFERENCES.reduceMotion
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function savePreferences(storage: StorageLike, preferences: Preferences): boolean {
  try {
    storage.set(SAVE_KEYS.preferences, JSON.stringify(preferences))
    return true
  } catch {
    return false
  }
}

export interface Records {
  readonly bestScore: number
  readonly bestMaxNumber: number
  readonly bestMaxChain: number
  readonly tutorialDone: boolean
}

export const DEFAULT_RECORDS: Records = { bestScore: 0, bestMaxNumber: 0, bestMaxChain: 0, tutorialDone: false }

export function loadRecords(storage: StorageLike): Records {
  const raw = readRaw(storage, SAVE_KEYS.records)
  if (!raw) return DEFAULT_RECORDS
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    if (!data || typeof data !== 'object') return DEFAULT_RECORDS
    return {
      bestScore: isInt(data.bestScore, 0, Number.MAX_SAFE_INTEGER) ? data.bestScore : 0,
      bestMaxNumber: isInt(data.bestMaxNumber, 0, RULES.maxTile) ? data.bestMaxNumber : 0,
      bestMaxChain: isInt(data.bestMaxChain, 0, 99) ? data.bestMaxChain : 0,
      tutorialDone: typeof data.tutorialDone === 'boolean' ? data.tutorialDone : false
    }
  } catch {
    return DEFAULT_RECORDS
  }
}

// 历史最高只取较大值，禁止累加。
export function mergeRecords(records: Records, value: { score: number; maxNumber: number; maxChain: number; tutorialDone?: boolean }): Records {
  return {
    bestScore: Math.max(records.bestScore, value.score),
    bestMaxNumber: Math.max(records.bestMaxNumber, value.maxNumber),
    bestMaxChain: Math.max(records.bestMaxChain, value.maxChain),
    tutorialDone: records.tutorialDone || (value.tutorialDone ?? false)
  }
}

export function saveRecords(storage: StorageLike, records: Records): boolean {
  try {
    storage.set(SAVE_KEYS.records, JSON.stringify(records))
    return true
  } catch {
    return false
  }
}
