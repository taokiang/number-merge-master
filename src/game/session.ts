import { RULES } from '../config/rules'
import { cloneBoard, isBoardEmpty, placeBottomRow, topRowOccupied } from '../core/board'
import { hasLegalMove, type Direction } from '../core/input'
import { drawPreviewRow } from '../core/spawn'
import { applyMove, previewMove, type MovePreview, type MoveResult } from './move'
import { createNewGame, createTutorialGame, reorderPreview, type FailReason, type GameState, type ReorderResult } from './state'
import { tutorialAllowsMove, type TutorialStep } from './tutorial'

export type SessionPhase = 'playing' | 'confirm' | 'rescue' | 'settled'

export interface PendingMove {
  readonly from: number
  readonly direction: Direction
}

export interface AlarmState {
  readonly active: boolean
  readonly remainingMs: number
  readonly at: number
}

export interface Session {
  readonly game: GameState
  readonly phase: SessionPhase
  readonly pending: PendingMove | null
  readonly rescueUsed: boolean
  readonly bestScore: number
  readonly alarm: AlarmState
  readonly hidden: boolean
  readonly paused: boolean
  readonly resumeWaiting: boolean
  readonly tutorialStep: TutorialStep
  // 本局首次警报的前 5 秒显示「清空最上面一行」，之后不再显示。
  readonly alarmHintShown: boolean
}

export function createSession(seed: number, now: number, bestScore = 0): Session {
  return {
    game: createNewGame(seed),
    phase: 'playing',
    pending: null,
    rescueUsed: false,
    bestScore: Math.max(bestScore, 0),
    alarm: { active: false, remainingMs: 0, at: now },
    hidden: false,
    paused: false,
    resumeWaiting: false,
    tutorialStep: 0,
    alarmHintShown: false
  }
}

export function createTutorialSession(seed = 1, now = 0, bestScore = 0): Session {
  const base = createSession(seed, now, bestScore)
  return { ...base, game: createTutorialGame(seed), tutorialStep: 1 }
}

export function advanceTutorial(session: Session): Session {
  if (session.tutorialStep !== 2) return session
  return { ...session, tutorialStep: 3 }
}

// 跳过或重看退出：保留当前棋盘与分数，仅解除教学输入限制。
export function skipTutorial(session: Session): Session {
  if (session.tutorialStep === 0) return session
  return { ...session, tutorialStep: 0, pending: null }
}

// 警报只在可操作的前台时间流逝：拖动、调序、危险确认期间继续；救援/结算、暂停、切后台冻结。
function isRunning(session: Session): boolean {
  return !session.hidden && !session.paused && !session.resumeWaiting &&
    (session.phase === 'playing' || session.phase === 'confirm')
}

function fail(session: Session, reason: FailReason, now: number): Session {
  return {
    ...session,
    game: { ...session.game, failReason: reason },
    phase: session.rescueUsed ? 'settled' : 'rescue',
    pending: null,
    alarm: { active: false, remainingMs: 0, at: now },
    tutorialStep: 0
  }
}

export function tick(session: Session, now: number): Session {
  if (!session.alarm.active || !isRunning(session)) return session
  const elapsed = Math.max(0, now - session.alarm.at)
  const remaining = Math.max(0, session.alarm.remainingMs - elapsed)
  if (remaining <= 0) return fail(session, 'timeout', now)
  return {
    ...session,
    alarm: { active: true, remainingMs: remaining, at: now },
    alarmHintShown: session.alarmHintShown || remaining <= RULES.alarmMs - 5000
  }
}

export function setHidden(session: Session, hidden: boolean, now: number): Session {
  if (session.hidden === hidden) return session
  if (hidden) return { ...tick(session, now), hidden: true }
  const resumed: Session = {
    ...session,
    hidden: false,
    alarm: session.alarm.active ? { ...session.alarm, at: now } : session.alarm
  }
  // 从后台返回时警报仍在计时则等待玩家轻触棋盘，避免回来瞬间被扣时；无警报直接恢复。
  if (session.alarm.active && (session.phase === 'playing' || session.phase === 'confirm')) {
    return { ...resumed, resumeWaiting: true }
  }
  return resumed
}

export function previewDirection(session: Session, from: number, direction: Direction): MovePreview | null {
  if (session.phase !== 'playing') return null
  return previewMove(session.game, from, direction)
}

export function requestConfirm(session: Session, from: number, direction: Direction, now: number): Session {
  if (session.phase !== 'playing') return session
  const ticked = tick(session, now)
  if (ticked.phase !== 'playing') return ticked
  if (ticked.tutorialStep === 2) return ticked
  if ((ticked.tutorialStep === 1 || ticked.tutorialStep === 3) && !tutorialAllowsMove(ticked.tutorialStep, from, direction)) {
    return ticked
  }
  const preview = previewMove(ticked.game, from, direction)
  if (!preview || !preview.requiresConfirm) return ticked
  return { ...ticked, phase: 'confirm', pending: { from, direction } }
}

export function cancelConfirm(session: Session, now: number): Session {
  if (session.phase !== 'confirm') return session
  const ticked = tick(session, now)
  if (ticked.phase !== 'confirm') return ticked
  return { ...ticked, phase: 'playing', pending: null }
}

function applyResult(session: Session, result: MoveResult, now: number): Session {
  const game = result.state
  const occupied = topRowOccupied(game.board)
  let alarm: AlarmState
  if (!occupied) alarm = { active: false, remainingMs: 0, at: now }
  else if (session.alarm.active) alarm = { ...session.alarm, at: now }
  else alarm = { active: true, remainingMs: RULES.alarmMs, at: now }
  const phase: SessionPhase = game.failReason !== null
    ? (session.rescueUsed ? 'settled' : 'rescue')
    : 'playing'
  let tutorialStep: TutorialStep = session.tutorialStep
  if (phase !== 'playing') tutorialStep = 0
  else if (session.tutorialStep === 1) tutorialStep = 2
  else if (session.tutorialStep === 3) tutorialStep = 4
  else if (session.tutorialStep === 4) tutorialStep = 0
  return {
    ...session,
    game,
    phase,
    pending: null,
    bestScore: Math.max(session.bestScore, game.score),
    alarm,
    tutorialStep
  }
}

// 提交前先计入已流逝时间；已超时则丢弃动作。已接收的动作完整结算后再判负。
export function submitMove(session: Session, from: number, direction: Direction, now: number): Session {
  if (session.phase !== 'playing' && session.phase !== 'confirm') return session
  const ticked = tick(session, now)
  if (ticked.phase !== 'playing' && ticked.phase !== 'confirm') return ticked
  if (ticked.tutorialStep === 2) return ticked
  if ((ticked.tutorialStep === 1 || ticked.tutorialStep === 3) && !tutorialAllowsMove(ticked.tutorialStep, from, direction)) {
    return ticked
  }
  const result = applyMove(ticked.game, from, direction)
  if (!result) return ticked
  return applyResult(ticked, result, now)
}

export function confirmMove(session: Session, now: number): Session {
  if (session.phase !== 'confirm' || !session.pending) return session
  return submitMove(session, session.pending.from, session.pending.direction, now)
}

// 接受救援：清除最上两行，保留分数、预览、调序与最大数；空盘按第 4 条补给。
export function rescueAccept(session: Session, now: number): Session {
  if (session.phase !== 'rescue') return session
  const rows = cloneBoard(session.game.board)
  for (let r = 0; r < RULES.rescueRows && r < RULES.rows; r++) {
    for (let c = 0; c < RULES.cols; c++) rows[r]![c] = 0
  }
  let game: GameState = { ...session.game, board: rows, failReason: null }
  if (isBoardEmpty(game.board)) {
    const fill = game.preview.slice()
    const maxNumber = Math.max(game.maxNumber, ...fill)
    const drawn = drawPreviewRow(game.random, maxNumber)
    game = {
      ...game,
      board: placeBottomRow(fill),
      preview: drawn.row,
      random: drawn.state,
      maxNumber
    }
  }
  if (!hasLegalMove(game.board)) {
    return {
      ...session,
      game: { ...game, failReason: 'no-moves' },
      phase: 'settled',
      pending: null,
      rescueUsed: true,
      alarm: { active: false, remainingMs: 0, at: now }
    }
  }
  return {
    ...session,
    game,
    phase: 'playing',
    pending: null,
    rescueUsed: true,
    alarm: topRowOccupied(game.board)
      ? { active: true, remainingMs: RULES.alarmMs, at: now }
      : { active: false, remainingMs: 0, at: now }
  }
}

export function rescueDecline(session: Session, now: number): Session {
  if (session.phase !== 'rescue') return session
  return {
    ...session,
    phase: 'settled',
    pending: null,
    alarm: { active: false, remainingMs: 0, at: now }
  }
}

export function restartSession(session: Session, seed: number, now: number): Session {
  return createSession(seed, now, session.bestScore)
}

// 进入暂停：先计入已流逝时间；确认中的移位视为取消（未提交、不计步）。
export function pauseSession(session: Session, now: number): Session {
  if (session.phase !== 'playing' && session.phase !== 'confirm') return session
  const ticked = tick(session, now)
  if (ticked.phase !== 'playing' && ticked.phase !== 'confirm') return ticked
  return { ...ticked, phase: 'playing', pending: null, paused: true, resumeWaiting: false }
}

// 继续游戏：若警报仍在计时，等玩家点棋盘后才恢复，该点击不移动方块。
export function resumeSession(session: Session, now: number): Session {
  if (!session.paused) return session
  if (session.alarm.active) {
    return { ...session, paused: false, resumeWaiting: true, alarm: { ...session.alarm, at: now } }
  }
  return { ...session, paused: false, resumeWaiting: false }
}

export function acknowledgeResume(session: Session, now: number): Session {
  if (!session.resumeWaiting) return session
  return {
    ...session,
    resumeWaiting: false,
    alarm: session.alarm.active ? { ...session.alarm, at: now } : session.alarm
  }
}

export interface SessionReorderResult {
  readonly session: Session
  readonly applied: boolean
  readonly reason: ReorderResult['reason']
}

// 调序不计步、不抽数；警报继续计时。
export function reorderInSession(session: Session, first: number, second: number, now: number): SessionReorderResult {
  if (session.phase !== 'playing' || session.paused) return { session, applied: false, reason: 'invalid' }
  const ticked = tick(session, now)
  if (ticked.phase !== 'playing') return { session: ticked, applied: false, reason: 'invalid' }
  const outcome = reorderPreview(ticked.game, first, second)
  if (!outcome.swapped) return { session: ticked, applied: false, reason: outcome.reason }
  return { session: { ...ticked, game: outcome.state }, applied: true, reason: outcome.reason }
}
