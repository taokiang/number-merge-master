import { expect, it } from 'vitest'
import { boardMax, isBoardEmpty, topRowOccupied } from '../../src/core/board'
import { legalMoves } from '../../src/core/input'
import { previewMove } from '../../src/game/move'
import {
  acknowledgeResume, advanceTutorial, cancelConfirm, confirmMove, createSession, createTutorialSession,
  pauseSession, reorderInSession, requestConfirm, rescueAccept, rescueDecline, resumeSession, setHidden,
  skipTutorial, submitMove, tick, type Session
} from '../../src/game/session'
import { deserializeSession, saveProgress, loadProgress, type StorageLike } from '../../src/game/save'

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>()
  get(key: string): string | null { return this.data.get(key) ?? null }
  set(key: string, value: string): void { this.data.set(key, value) }
}

function rng(seed: number) {
  let state = (seed >>> 0) || 1
  return () => {
    state ^= state << 13; state >>>= 0
    state ^= state >>> 17
    state ^= state << 5; state >>>= 0
    return state / 4294967296
  }
}

function assertStableBoard(session: Session) {
  const board = session.game.board
  for (let c = 0; c < 5; c++) {
    let seenEmpty = false
    for (let r = 6; r >= 0; r--) {
      const value = board[r]![c]!
      if (value === 0) { seenEmpty = true; continue }
      // 压实：非空下方不能出现空位
      expect(seenEmpty, `列 ${c} 第 ${r} 行悬空`).toBe(false)
    }
    let gap = false
    for (let r = 0; r < 7; r++) {
      const value = board[r]![c]!
      if (value === 0) { gap = true; continue }
      if (!gap && r < 6) {
        expect(board[r + 1]![c], `列 ${c} 第 ${r} 行存在未合成纵向同数 ${value}`).not.toBe(value)
      }
    }
  }
  expect(session.game.preview).toHaveLength(5)
  for (const value of session.game.preview) {
    expect(Number.isInteger(value)).toBe(true)
    expect(value).toBeGreaterThanOrEqual(1)
    expect(value).toBeLessThanOrEqual(21)
  }
  expect(session.game.score).toBeGreaterThanOrEqual(0)
  expect(session.game.maxNumber).toBeGreaterThanOrEqual(boardMax(board))
  expect(session.game.maxNumber).toBeLessThanOrEqual(21)
  expect(session.game.reorderTokens).toBeGreaterThanOrEqual(0)
  expect(session.game.reorderTokens).toBeLessThanOrEqual(2)
}

function comparePersisted(a: Session, b: Session) {
  expect(b.game).toEqual(a.game)
  expect(b.phase).toBe(a.phase === 'confirm' ? 'playing' : a.phase)
  expect(b.rescueUsed).toBe(a.rescueUsed)
  expect(b.bestScore).toBe(a.bestScore)
  expect(b.tutorialStep).toBe(a.tutorialStep === 4 && a.phase === 'confirm' ? 4 : a.tutorialStep)
}

it('随机对局模糊不变量：盘面稳定、存档往返一致、暂停/后台/调序/救援不重复结算', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const rand = rng(seed * 7919 + 17)
    let now = 0
    const storage = new MemoryStorage()
    let session = createSession(seed, 0, 0)
    let seq = 0
    for (let step = 0; step < 90; step++) {
      const action = rand()
      if (session.phase === 'rescue') {
        if (rand() < 0.5) session = rescueAccept(session, now)
        else session = rescueDecline(session, now)
        now += 100
        continue
      }
      if (session.phase === 'settled') break

      if (action < 0.08) {
        // 暂停/继续/点击恢复
        session = pauseSession(session, now)
        session = resumeSession(session, now + 50)
        if (session.resumeWaiting) session = acknowledgeResume(session, now + 100)
        now += 150
      } else if (action < 0.14) {
        // 切后台并返回
        session = setHidden(session, true, now)
        const before = session.alarm.remainingMs
        session = tick(session, now + 5000)
        expect(session.alarm.remainingMs).toBe(before)
        session = setHidden(session, false, now + 5000)
        if (session.resumeWaiting) session = acknowledgeResume(session, now + 5100)
        now += 5200
      } else if (action < 0.20 && session.game.reorderTokens > 0) {
        const before = session
        const outcome = reorderInSession(session, Math.floor(rand() * 5), Math.floor(rand() * 5), now)
        session = outcome.session
        expect(session.game.steps).toBe(before.game.steps)
        expect(session.game.score).toBe(before.game.score)
        expect(session.game.board).toEqual(before.game.board)
        now += 100
      } else if (action < 0.26) {
        // 存档 → 读档，验证持久化状态一致
        seq += 1
        const saved = saveProgress(storage, session.phase === 'confirm' ? cancelConfirm(session, now) : session, { gameId: `g-fuzz-${seed}`, savedAt: now })
        expect(saved.ok).toBe(true)
        const loaded = loadProgress(storage)
        expect(loaded.status).toBe('ok')
        const restored = deserializeSession(loaded.snapshot!, now + 1000)
        comparePersisted(session.phase === 'confirm' ? cancelConfirm(session, now) : session, restored)
        // 恢复后的计时冻结至轻触
        if (restored.alarm.active) {
          const frozen = tick(restored, now + 5000).alarm.remainingMs
          expect(frozen).toBe(restored.alarm.remainingMs)
          session = acknowledgeResume(restored, now + 5000)
        } else {
          session = restored
        }
        now += 5000
      } else {
        const moves = legalMoves(session.game.board)
        if (moves.length === 0) break
        const move = moves[Math.floor(rand() * moves.length)]!
        const preview = previewMove(session.game, move.from, move.direction)!
        const before = session
        now += 1000
        session = submitMove(session, move.from, move.direction, now)
        // 一次只记一步（除非已经超时判负导致丢弃）
        if (session.phase === 'playing' || session.phase === 'confirm' || session.phase === 'rescue' || session.phase === 'settled') {
          expect(session.game.steps - before.game.steps === 0 || session.game.steps - before.game.steps === 1).toBe(true)
        }
        if (preview.requiresConfirm && session.phase === 'confirm') {
          if (rand() < 0.3) session = cancelConfirm(session, now + 50)
          else session = confirmMove(session, now + 50)
          now += 50
        }
        if (session.phase === 'playing' || session.phase === 'rescue' || session.phase === 'settled') {
          assertStableBoard(session)
          if (session.game.failReason === null) {
            expect(topRowOccupied(session.game.board) && session.alarm.active ? true : !topRowOccupied(session.game.board) || session.alarm.active).toBe(true)
          }
          if (isBoardEmpty(session.game.board)) {
            expect(session.game.board[6]!.some(v => v !== 0)).toBe(true)
          }
        }
      }
    }
  }
})

it('教学随机错误操作不推进，完成后存档与正式局一致且不重复', () => {
  const rand = rng(4242)
  for (let seed = 1; seed <= 12; seed++) {
    let s = createTutorialSession(seed, 0)
    let now = 0
    let guard = 0
    const storage = new MemoryStorage()
    while (s.tutorialStep > 0 && guard++ < 60) {
      const step = s.tutorialStep
      if (step === 2) {
        if (rand() < 0.5) s = advanceTutorial(s)
        else s = submitMove(s, 30, 'right', now + 100)
        now += 100
        continue
      }
      if (step === 4) {
        const moves = legalMoves(s.game.board)
        const move = moves[Math.floor(rand() * moves.length)]!
        const preview = previewMove(s.game, move.from, move.direction)!
        const before = s
        s = submitMove(s, move.from, move.direction, now + 100)
        now += 100
        if (s.phase === 'confirm' && preview.requiresConfirm) s = confirmMove(s, now)
        if (s.phase === 'rescue') s = rescueAccept(s, now)
        expect(s.game.steps).toBeGreaterThanOrEqual(before.game.steps)
        expect(s.tutorialStep).toBe(0)
        break
      }
      const moves = legalMoves(s.game.board)
      if (rand() < 0.35) {
        // 随机错误操作应被拒绝
        const move = moves[Math.floor(rand() * moves.length)]!
        const before = s.game
        s = submitMove(s, move.from, move.direction, now + 100)
        now += 100
        const allowed = (step === 1 && move.from === 30 && move.direction === 'right') ||
          (step === 3 && move.from === 34 && move.direction === 'left')
        if (!allowed && s.tutorialStep === step) expect(s.game).toEqual(before)
      } else {
        if (step === 1) s = submitMove(s, 30, 'right', now + 100)
        else s = submitMove(s, 34, 'left', now + 100)
        now += 100
        expect(s.tutorialStep).toBe(step === 1 ? 2 : 4)
      }
    }
    expect(s.tutorialStep).toBe(0)
    // 完成后与普通局一样可存档、恢复、继续
    const saved = saveProgress(storage, s, { gameId: `g-tut-${seed}`, savedAt: now })
    expect(saved.ok).toBe(true)
    const restored = deserializeSession(loadProgress(storage).snapshot!, now + 100)
    expect(restored.game).toEqual(s.game)
    expect(restored.tutorialStep).toBe(0)
    const skipped = skipTutorial(createTutorialSession(seed, 0))
    expect(skipped.tutorialStep).toBe(0)
  }
})
