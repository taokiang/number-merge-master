import { expect, it } from 'vitest'
import { emptyBoard, topRowOccupied } from '../../src/core/board'
import { drawPreviewRow } from '../../src/core/spawn'
import { hasLegalMove } from '../../src/core/input'
import { createTutorialGame, type GameState } from '../../src/game/state'
import {
  acknowledgeResume, advanceTutorial, cancelConfirm, confirmMove, createSession, createTutorialSession,
  pauseSession, previewDirection, reorderInSession, requestConfirm, rescueAccept, rescueDecline,
  restartSession, resumeSession, setHidden, skipTutorial, submitMove, tick, type Session
} from '../../src/game/session'

const cell = (row: number, col: number) => (row - 1) * 5 + col

function boardWith(cols: Record<number, readonly number[]>): number[][] {
  const board = emptyBoard()
  for (const key of Object.keys(cols)) {
    const col = Number(key)
    cols[col]!.forEach((value, i) => { board[6 - i]![col] = value })
  }
  return board
}

function sessionWith(game: Partial<GameState>, extra: Partial<Session> = {}): Session {
  const base = createSession(1, 0)
  return { ...base, game: { ...createTutorialGame(1), ...game }, ...extra }
}

it('首次教学：错误拖动回弹，四步得分与补行符合策划，第 4 步任意有效操作结束', () => {
  let s = createTutorialSession(1, 0)
  expect(s.tutorialStep).toBe(1)
  expect(s.game.board[5]).toEqual([0, 4, 0, 0, 0])
  expect(s.game.board[6]).toEqual([3, 3, 2, 0, 1])
  expect(s.game.preview).toEqual([1, 1, 3, 2, 4])

  // 第 1 步只接受 A7→B7：错误拖动与原位不改变状态
  const wrong1 = submitMove(s, cell(7, 2), 'left', 0)
  expect(wrong1.game).toEqual(s.game)
  expect(wrong1.tutorialStep).toBe(1)
  expect(submitMove(s, cell(7, 4), 'left', 0).game).toEqual(s.game)
  // 第 1 步 A7→B7：11 分、2 连锁，进入自动演示第 2 步
  s = submitMove(s, cell(7, 0), 'right', 0)
  expect(s.phase).toBe('playing')
  expect(s.game.score).toBe(11)
  expect(s.game.maxChain).toBe(2)
  expect(s.game.rowsAdded).toBe(0)
  expect(s.game.board[5]).toEqual([0, 0, 0, 0, 0])
  expect(s.game.board[6]).toEqual([0, 5, 2, 0, 1])
  expect(s.tutorialStep).toBe(2)
  // 第 2 步自动演示期间不接受操作，推进后进入第 3 步
  expect(submitMove(s, cell(7, 4), 'left', 10).game).toEqual(s.game)
  expect(requestConfirm(s, cell(7, 4), 'left', 10).tutorialStep).toBe(2)
  s = advanceTutorial(s)
  expect(s.tutorialStep).toBe(3)
  // 第 3 步只接受 E7→D7：补 1 行、不扣预览以外的分数
  expect(submitMove(s, cell(7, 0), 'right', 20).game).toEqual(s.game)
  s = submitMove(s, cell(7, 4), 'left', 20)
  expect(s.game.score).toBe(11)
  expect(s.game.rowsAdded).toBe(1)
  expect(s.game.board[5]).toEqual([0, 5, 2, 1, 0])
  expect(s.game.board[6]).toEqual([1, 1, 3, 2, 4])
  expect(s.tutorialStep).toBe(4)
  // 第 4 步解除限制：任意有效操作完成教学，按提示 A7→B7 得 12 分
  s = submitMove(s, cell(7, 0), 'right', 30)
  expect(s.tutorialStep).toBe(0)
  expect(s.game.score).toBe(12)
  expect(s.game.board[5]).toEqual([0, 5, 2, 1, 0])
  expect(s.game.board[6]).toEqual([0, 2, 3, 2, 4])
})

it('跳过教学保留已结算棋盘并解除输入限制', () => {
  let s = createTutorialSession(1, 0)
  s = submitMove(s, cell(7, 0), 'right', 0)
  s = advanceTutorial(s)
  const skipped = skipTutorial(s)
  expect(skipped.tutorialStep).toBe(0)
  expect(skipped.game.score).toBe(11)
  expect(skipped.game.board).toEqual(s.game.board)
  expect(skipped.game.preview).toEqual(s.game.preview)
  expect(skipped.game.random).toEqual(s.game.random)
  const shifted = submitMove(skipped, cell(7, 4), 'left', 10)
  expect(shifted.game.steps).toBe(s.game.steps + 1)
  expect(shifted.game.rowsAdded).toBe(1)
})

it('首次警报前 5 秒显示提示，之后与下次警报不再显示', () => {
  const board = boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 1: [2, 2], 2: [4, 4] })
  let s = sessionWith({ board, maxNumber: 4 })
  expect(s.alarmHintShown).toBe(false)
  s = submitMove(s, cell(6, 1), 'down', 0)
  expect(s.alarm.active).toBe(true)
  expect(s.alarmHintShown).toBe(false)
  s = tick(s, 4999)
  expect(s.alarm.remainingMs).toBe(15001)
  expect(s.alarmHintShown).toBe(false)
  s = tick(s, 5000)
  expect(s.alarm.remainingMs).toBe(15000)
  expect(s.alarmHintShown).toBe(true)
})

it('警报首次占用给 20 秒，持续占用不重置，清空后解除', () => {
  const board = boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 1: [2, 2], 2: [4, 4] })
  let s = sessionWith({ board, maxNumber: 4 })
  expect(s.alarm.active).toBe(false)

  s = submitMove(s, cell(6, 1), 'down', 0) // B 列 2+2，顶行仍占用
  expect(s.phase).toBe('playing')
  expect(s.alarm).toEqual({ active: true, remainingMs: 20000, at: 0 })
  s = tick(s, 3000)
  expect(s.alarm.remainingMs).toBe(17000)

  s = submitMove(s, cell(6, 2), 'down', 3000) // C 列 4+4，持续占用沿用剩余
  expect(s.alarm.active).toBe(true)
  expect(s.alarm.remainingMs).toBe(17000)

  const clear = sessionWith(
    { board: boardWith({ 0: [3], 1: [3] }), maxNumber: 3 },
    { alarm: { active: true, remainingMs: 5000, at: 0 } }
  )
  const cleared = submitMove(clear, cell(7, 0), 'right', 1000) // A7→B7 合成后 A 列下落清顶
  expect(cleared.phase).toBe('playing')
  expect(cleared.game.score).toBe(3)
  expect(cleared.alarm.active).toBe(false)
  expect(topRowOccupied(cleared.game.board)).toBe(false)
})

it('警报超时进入救援，已用救援则直接结算', () => {
  const base = sessionWith({}, { alarm: { active: true, remainingMs: 5000, at: 0 } })
  const still = tick(base, 4999)
  expect(still.phase).toBe('playing')
  expect(still.alarm.remainingMs).toBe(1)
  const failed = tick(still, 5000)
  expect(failed.phase).toBe('rescue')
  expect(failed.game.failReason).toBe('timeout')
  expect(failed.alarm.active).toBe(false)
  expect(failed.pending).toBeNull()

  const used = tick({ ...base, rescueUsed: true }, 5000)
  expect(used.phase).toBe('settled')
  expect(used.game.failReason).toBe('timeout')
})

it('剩余 100 毫秒提交清顶动作结算优先；零时提交丢弃动作', () => {
  const board = boardWith({ 0: [3], 1: [3, 3] }) // A 列顶 3 + 底 3，B 列自底 3,3
  const base = sessionWith({ board, maxNumber: 3 }, { alarm: { active: true, remainingMs: 100, at: 0 } })
  const ok = submitMove(base, cell(7, 0), 'right', 50) // A7(3) 与 B7(3) 合成
  expect(ok.phase).toBe('playing')
  expect(ok.game.score).toBe(3)
  expect(ok.game.steps).toBe(1)
  expect(ok.alarm.active).toBe(false)

  const late = submitMove(base, cell(7, 0), 'right', 100)
  expect(late.phase).toBe('rescue')
  expect(late.game.failReason).toBe('timeout')
  expect(late.game.steps).toBe(0)
  expect(late.game.score).toBe(0)
  expect(late.game.board).toEqual(base.game.board)
})

it('危险移位确认：确认后结算，取消不计步；确认中计时归零未提交', () => {
  const board = boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 3: [1] })
  const base = sessionWith({ board, maxNumber: 2 }, { alarm: { active: true, remainingMs: 2000, at: 0 } })
  const preview = previewDirection(base, cell(7, 3), 'right')
  expect(preview).toMatchObject({ kind: 'danger', requiresConfirm: true, wouldFail: 'refill-blocked' })

  const confirm = requestConfirm(base, cell(7, 3), 'right', 0)
  expect(confirm.phase).toBe('confirm')
  expect(previewDirection(confirm, cell(7, 3), 'right')).toBeNull()

  const cancelled = cancelConfirm(confirm, 100)
  expect(cancelled.phase).toBe('playing')
  expect(cancelled.pending).toBeNull()
  expect(cancelled.game.steps).toBe(0)
  expect(cancelled.alarm.remainingMs).toBe(1900)

  const confirmed = confirmMove(confirm, 10)
  expect(confirmed.phase).toBe('rescue')
  expect(confirmed.game.failReason).toBe('refill-blocked')
  expect(confirmed.game.steps).toBe(1)
  expect(confirmed.game.preview).toEqual(base.game.preview)

  const expired = tick(confirm, 2000)
  expect(expired.phase).toBe('rescue')
  expect(expired.game.failReason).toBe('timeout')
  expect(expired.pending).toBeNull()
  expect(expired.game.steps).toBe(0)
})

it('救援：清除上面两行、保留分数与预览；拒绝进入结算；再次失败不能重复救援', () => {
  const board = boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 3: [1] })
  const before = sessionWith({ board, maxNumber: 2, score: 7, steps: 3, reorderTokens: 1, count21: 2, preview: [2, 3, 4, 1, 2] })
  const blocked = confirmMove(requestConfirm(before, cell(7, 3), 'right', 0), 0)
  expect(blocked.phase).toBe('rescue')
  expect(blocked.game.failReason).toBe('refill-blocked')
  const rescued = rescueAccept(blocked, 100)
  expect(rescued.phase).toBe('playing')
  expect(rescued.rescueUsed).toBe(true)
  expect(rescued.game.failReason).toBeNull()
  expect(rescued.game.score).toBe(7)
  expect(rescued.game.steps).toBe(4)
  expect(rescued.game.reorderTokens).toBe(1)
  expect(rescued.game.count21).toBe(2)
  expect(rescued.game.preview).toEqual(before.game.preview)
  expect(rescued.game.board[0]).toEqual([0, 0, 0, 0, 0])
  expect(rescued.game.board[1]).toEqual([0, 0, 0, 0, 0])
  expect(hasLegalMove(rescued.game.board)).toBe(true)
  expect(rescued.alarm.active).toBe(false)

  const declined = rescueDecline(blocked, 100)
  expect(declined.phase).toBe('settled')
  expect(declined.game.failReason).toBe('refill-blocked')
  expect(declined.rescueUsed).toBe(false)

  const again = tick({ ...sessionWith({}, { alarm: { active: true, remainingMs: 100, at: 0 } }), rescueUsed: true }, 100)
  expect(again.phase).toBe('settled')
})

it('救援后空盘免费补给当前预览并刷新；仍无合法步直接结算', () => {
  const emptyBoardCase = emptyBoard()
  emptyBoardCase[0] = [1, 0, 0, 0, 0]
  emptyBoardCase[1] = [2, 0, 0, 0, 0]
  const base = sessionWith({
    board: emptyBoardCase,
    preview: [1, 1, 3, 2, 4],
    score: 12,
    failReason: 'timeout'
  }, { phase: 'rescue' })
  const filled = rescueAccept(base, 0)
  expect(filled.phase).toBe('playing')
  expect(filled.rescueUsed).toBe(true)
  expect(filled.game.score).toBe(12)
  expect(filled.game.board[6]).toEqual([1, 1, 3, 2, 4])
  const drawn = drawPreviewRow(base.game.random, base.game.maxNumber)
  expect(filled.game.preview).toEqual(drawn.row)
  expect(filled.game.random).toEqual(drawn.state)

  const dead = emptyBoard()
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 5; c++) dead[r]![c] = (r + c) % 2 === 0 ? 1 : 2
  }
  const deadBase = sessionWith({ board: dead, failReason: 'refill-blocked' }, { phase: 'rescue' })
  const settled = rescueAccept(deadBase, 0)
  expect(settled.phase).toBe('settled')
  expect(settled.game.failReason).toBe('no-moves')
  expect(settled.rescueUsed).toBe(true)
})

it('切后台冻结警报，返回后等待轻触棋盘再继续', () => {
  const base = sessionWith({}, { alarm: { active: true, remainingMs: 5000, at: 0 } })
  const hidden = setHidden(base, true, 1000)
  expect(hidden.hidden).toBe(true)
  expect(hidden.alarm.remainingMs).toBe(4000)
  expect(tick(hidden, 60000).alarm.remainingMs).toBe(4000)
  const shown = setHidden(hidden, false, 60000)
  expect(shown.alarm.remainingMs).toBe(4000)
  expect(shown.resumeWaiting).toBe(true)
  expect(tick(shown, 61000).alarm.remainingMs).toBe(4000)
  const acked = acknowledgeResume(shown, 61000)
  expect(acked.resumeWaiting).toBe(false)
  expect(tick(acked, 62000).alarm.remainingMs).toBe(3000)
  const quiet = setHidden(setHidden(sessionWith({}), true, 0), false, 1000)
  expect(quiet.resumeWaiting).toBe(false)
})

it('最高分随得分更新，重开保留最高分并重置对局', () => {
  const tutorial = createTutorialGame(1)
  let s = sessionWith({
    board: tutorial.board, preview: tutorial.preview, maxNumber: tutorial.maxNumber
  })
  s = submitMove(s, cell(7, 0), 'right', 0)
  expect(s.game.score).toBe(11)
  expect(s.bestScore).toBe(11)
  const restarted = restartSession(s, 20261224, 1000)
  expect(restarted.game.score).toBe(0)
  expect(restarted.game.steps).toBe(0)
  expect(restarted.bestScore).toBe(11)
  expect(restarted.phase).toBe('playing')
  expect(restarted.rescueUsed).toBe(false)
  expect(restarted.alarm.active).toBe(false)
})

it('暂停冻结警报；继续后等点棋盘才恢复计时', () => {
  const base = sessionWith({}, { alarm: { active: true, remainingMs: 5000, at: 0 } })
  const paused = pauseSession(base, 1000)
  expect(paused.paused).toBe(true)
  expect(paused.alarm.remainingMs).toBe(4000)
  expect(tick(paused, 9999).alarm.remainingMs).toBe(4000)
  const resumed = resumeSession(paused, 10000)
  expect(resumed.paused).toBe(false)
  expect(resumed.resumeWaiting).toBe(true)
  expect(resumed.alarm.remainingMs).toBe(4000)
  expect(tick(resumed, 20000).alarm.remainingMs).toBe(4000)
  const acked = acknowledgeResume(resumed, 20000)
  expect(acked.resumeWaiting).toBe(false)
  expect(tick(acked, 21000).alarm.remainingMs).toBe(3000)

  const quiet = resumeSession(pauseSession(sessionWith({}), 0), 100)
  expect(quiet.resumeWaiting).toBe(false)
  expect(quiet.paused).toBe(false)
})

it('确认中暂停视为取消未提交，不计步', () => {
  const board = boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 3: [1] })
  const base = sessionWith({ board, maxNumber: 2 }, { alarm: { active: true, remainingMs: 2000, at: 0 } })
  const confirm = requestConfirm(base, cell(7, 3), 'right', 0)
  expect(confirm.phase).toBe('confirm')
  const paused = pauseSession(confirm, 500)
  expect(paused.phase).toBe('playing')
  expect(paused.pending).toBeNull()
  expect(paused.game.steps).toBe(0)
  expect(paused.alarm.remainingMs).toBe(1500)
})

it('会话内调序：交换预览并扣次，不计步且警报继续计时', () => {
  const base = sessionWith({ preview: [3, 1, 1, 2, 4], reorderTokens: 2, maxNumber: 3 },
    { alarm: { active: true, remainingMs: 5000, at: 0 } })
  const swapped = reorderInSession(base, 0, 2, 1000)
  expect(swapped.applied).toBe(true)
  expect(swapped.reason).toBe('ok')
  expect(swapped.session.game.preview).toEqual([1, 1, 3, 2, 4])
  expect(swapped.session.game.reorderTokens).toBe(1)
  expect(swapped.session.game.steps).toBe(base.game.steps)
  expect(swapped.session.game.random).toEqual(base.game.random)
  expect(swapped.session.alarm.remainingMs).toBe(4000)

  const sameValue = reorderInSession(base, 1, 2, 1000)
  expect(sameValue.applied).toBe(false)
  expect(sameValue.reason).toBe('same-value')
  expect(sameValue.session.game.reorderTokens).toBe(2)

  const noTokens = reorderInSession({ ...base, game: { ...base.game, reorderTokens: 0 } }, 0, 2, 1000)
  expect(noTokens.applied).toBe(false)
  expect(noTokens.reason).toBe('no-tokens')
  expect(reorderInSession({ ...base, paused: true }, 0, 2, 1000).applied).toBe(false)
  expect(reorderInSession({ ...base, phase: 'rescue' }, 0, 2, 1000).applied).toBe(false)
})
