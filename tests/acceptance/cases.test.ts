import { expect, it } from 'vitest'
import { boardMax, emptyBoard, topRowOccupied } from '../../src/core/board'
import { directionFromDrag, legalMoves, targetOf } from '../../src/core/input'
import { drawPreviewRow } from '../../src/core/spawn'
import { applyMove, previewMove } from '../../src/game/move'
import {
  acknowledgeResume, advanceTutorial, confirmMove, createSession, createTutorialSession, requestConfirm,
  rescueAccept, setHidden, submitMove, tick, previewDirection, type Session
} from '../../src/game/session'
import { createNewGame, createTutorialGame, reorderPreview, type GameState } from '../../src/game/state'
import {
  deserializeSession, loadProgress, saveProgress, serializeSession, type StorageLike
} from '../../src/game/save'
import { createFeedback } from '../../src/platform/wechat/feedback'
import { layout } from '../../src/ui/components/board-layout'
import { gameButtons, tutorialSkipRect } from '../../src/ui/screens/game-screen'

const cell = (row: number, col: number) => (row - 1) * 5 + col

function boardWith(cols: Record<number, readonly number[]>): number[][] {
  const board = emptyBoard()
  for (const key of Object.keys(cols)) {
    const col = Number(key)
    cols[col]!.forEach((value, i) => { board[6 - i]![col] = value })
  }
  return board
}

function fixture(board: readonly (readonly number[])[], preview: readonly number[], extra: Partial<GameState> = {}): GameState {
  const base = createTutorialGame(1)
  return { ...base, board, preview: [...preview], maxNumber: boardMax(board), ...extra }
}

function sessionWith(game: Partial<GameState>, extra: Partial<Session> = {}): Session {
  const base = createSession(1, 0)
  return { ...base, game: { ...createTutorialGame(1), ...game }, ...extra }
}

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>()
  get(key: string): string | null { return this.data.get(key) ?? null }
  set(key: string, value: string): void { this.data.set(key, value) }
}

it('01 按提示完成教学：11 分→补 1 行→12 分，末盘 B6/C6/D6=5/2/1', () => {
  let s = createTutorialSession(1, 0)
  expect(s.tutorialStep).toBe(1)
  // 第 1 步错误拖动（反向合并）回弹
  expect(submitMove(s, cell(7, 1), 'left', 0).game).toEqual(s.game)
  s = submitMove(s, cell(7, 0), 'right', 0)
  expect(s.game.score).toBe(11)
  expect(s.game.maxChain).toBe(2)
  expect(s.game.rowsAdded).toBe(0)
  expect(s.tutorialStep).toBe(2)
  s = advanceTutorial(s)
  s = submitMove(s, cell(7, 4), 'left', 100)
  expect(s.game.score).toBe(11)
  expect(s.game.rowsAdded).toBe(1)
  expect(s.game.board[5]).toEqual([0, 5, 2, 1, 0])
  expect(s.game.board[6]).toEqual([1, 1, 3, 2, 4])
  expect(s.tutorialStep).toBe(4)
  s = submitMove(s, cell(7, 0), 'right', 200)
  expect(s.tutorialStep).toBe(0)
  expect(s.game.score).toBe(12)
  expect(s.game.steps).toBe(3)
  expect(s.game.rowsAdded).toBe(1)
  expect(s.game.maxChain).toBe(2)
  expect(s.game.board[5]).toEqual([0, 5, 2, 1, 0])
  expect(s.game.board[6]).toEqual([0, 2, 3, 2, 4])
})

it('02 点按、回拖、拖出界、拖向异数：原位返回，不扣步、不补行、不改随机状态', () => {
  expect(directionFromDrag(35, 0, 100)).toBeNull() // 阈值内/回拖
  expect(directionFromDrag(0, 0, 100)).toBeNull() // 点按
  expect(directionFromDrag(30, 30, 100)).toBeNull() // 斜向相等不选
  expect(directionFromDrag(20, -80, 100)).toBe('up')
  const game = createNewGame(20261224)
  const before = JSON.stringify(game)
  const session = createSession(20261224, 0)
  expect(targetOf(game.board, cell(7, 0), 'left')).toBeNull() // 出界
  expect(targetOf(game.board, cell(1, 0), 'down')).toBeNull() // 空格起点
  expect(previewMove(game, cell(1, 0), 'up')).toBeNull()
  const rejected = submitMove(session, cell(1, 0), 'up', 0)
  expect(rejected).toEqual(session)
  expect(rejected.game.steps).toBe(0)
  expect(rejected.game.rowsAdded).toBe(0)
  expect(JSON.stringify(game)).toBe(before)
})

it('03 横移后上方同数落下合成：得分、免补行，首次自动合成按第 1 轮', () => {
  // A 列自底 3、1、3，B 列空；A6→B6，A 列两块 3 合成 4
  const state = fixture(boardWith({ 0: [3, 1, 3] }), [2, 2, 2, 2, 2])
  const result = applyMove(state, cell(6, 0), 'right')!
  expect(result.moveKind).toBe('shift')
  expect(result.penaltyRows).toBe(0)
  expect(result.state.rowsAdded).toBe(0)
  expect(result.state.score).toBe(3)
  expect(result.rounds).toEqual([{ round: 1, pairs: [3], points: 3 }])
  expect(result.state.board[6]![0]).toBe(4)
  expect(result.state.board[6]![1]).toBe(1)
})

it('04 同列四块 2 同时进入压实阶段：两轮后剩 4，共 10 分', () => {
  const state = fixture(boardWith({ 0: [2, 2, 2, 2], 3: [1] }), [3, 1, 1, 2, 4], { maxNumber: 2 })
  const result = applyMove(state, cell(7, 3), 'right')!
  expect(result.rounds.map(r => r.round)).toEqual([1, 2])
  expect(result.rounds[0]!.pairs.slice().sort()).toEqual([2, 2])
  expect(result.rounds[1]!.pairs).toEqual([3])
  expect(result.state.score).toBe(10)
  expect(result.state.board[6]![0]).toBe(4)
})

it('05 首轮两列同时合成 3 与 4：共 7 分，最高轮数为 1', () => {
  const state = fixture(boardWith({ 0: [3, 3], 1: [4, 4], 3: [1] }), [3, 1, 1, 2, 4], { maxNumber: 4 })
  const result = applyMove(state, cell(7, 3), 'right')!
  expect(result.rounds).toHaveLength(1)
  expect(result.rounds[0]!.pairs.slice().sort()).toEqual([3, 4])
  expect(result.state.score).toBe(7)
  expect(result.state.maxChain).toBe(1)
})

it('06 无合成移位、补行后触发连锁：只消耗一次预览，不再补第二行', () => {
  // A 列自底 2、3，C7 为 1，其余空；C7→D7，预览 24444
  const preview = [2, 4, 4, 4, 4]
  const state = fixture(boardWith({ 0: [2, 3], 2: [1] }), preview)
  const result = applyMove(state, cell(7, 2), 'right')!
  expect(result.penaltyRows).toBe(1)
  expect(result.state.rowsAdded).toBe(1)
  expect(result.rounds.map(r => r.pairs)).toEqual([[2], [3]])
  expect(result.rounds.map(r => r.points)).toEqual([2, 6])
  expect(result.gained).toBe(8)
  expect(result.state.score).toBe(8)
  // 消耗一次旧预览后按最新进度抽取下一行
  const expected = drawPreviewRow(state.random, result.state.maxNumber)
  expect(result.state.preview).toEqual(expected.row)
  expect(result.state.random).toEqual(expected.state)
  // 补行后新底行是旧预览，连锁结果在上方
  expect(result.state.board[6]).toEqual([4, 4, 4, 4, 4])
  expect(result.state.board[5]).toEqual([0, 0, 0, 1, 0])
})

it('07 20 与 20 第 1 轮合成：加 100 分，纪录 21，收走结果继续结算', () => {
  const state = fixture(boardWith({ 0: [20, 20] }), [1, 1, 3, 2, 4], { maxNumber: 20 })
  const result = applyMove(state, cell(6, 0), 'down')!
  expect(result.rounds).toEqual([{ round: 1, pairs: [20], points: 100 }])
  expect(result.gained).toBe(100)
  expect(result.state.score).toBe(100)
  expect(result.state.count21).toBe(1)
  expect(result.state.maxNumber).toBe(21)
  // 21 当轮收走，全盘为空时免费放入当前预览并刷新
  expect(result.emptyRefill).toBe(true)
  expect(result.state.board[6]).toEqual([1, 1, 3, 2, 4])
  const drawn = drawPreviewRow(state.random, 21)
  expect(result.state.preview).toEqual(drawn.row)
  expect(result.state.random).toEqual(drawn.state)
  for (const value of result.state.preview) {
    expect(value).toBeGreaterThanOrEqual(11)
    expect(value).toBeLessThanOrEqual(18)
  }
})

it('08 M 从 10 升至 11：旧预览不变，下次生成按新档位（候选 3–9）', () => {
  const preview = [4, 5, 6, 7, 8]
  const state = fixture(boardWith({ 0: [10, 10] }), preview, { maxNumber: 10 })
  const first = applyMove(state, cell(6, 0), 'down')!
  expect(first.gained).toBe(10)
  expect(first.state.maxNumber).toBe(11)
  expect(first.state.preview).toEqual(preview)
  expect(first.state.random).toEqual(state.random)
  expect(first.penaltyRows).toBe(0)
  // 下次按新档位 M=11 生成，候选 3–9
  const next = drawPreviewRow(first.state.random, first.state.maxNumber)
  expect(next.row).toHaveLength(5)
  for (const value of next.row) {
    expect(value).toBeGreaterThanOrEqual(3)
    expect(value).toBeLessThanOrEqual(9)
  }
  // 也验证旧预览在后续补行中被直接使用后，再抽的新预览来自 same random 且范围 3–9
  const extended = fixture(boardWith({ 0: [11, 1], 3: [1] }), preview, { maxNumber: 11, random: first.state.random })
  const second = applyMove(extended, cell(7, 3), 'right')!
  expect(second.penaltyRows).toBe(1)
  const expected = drawPreviewRow(first.state.random, 11)
  expect(second.state.preview).toEqual(expected.row)
  for (const value of second.state.preview) {
    expect(value).toBeGreaterThanOrEqual(3)
    expect(value).toBeLessThanOrEqual(9)
  }
})

it('09 达到 3/5/3 轮：调序依次 1、2、2；交换两个异数后余 1', () => {
  const chain = (tokens: number, bottomUp: readonly number[]) => {
    const state = fixture(boardWith({ 0: bottomUp, 3: [1] }), [3, 1, 1, 2, 4], { maxNumber: boardMax(boardWith({ 0: bottomUp })), reorderTokens: tokens })
    return applyMove(state, cell(7, 3), 'right')!
  }
  const three = chain(0, [2, 2, 3, 4])
  expect(three.rounds.map(r => r.round)).toEqual([1, 2, 3])
  expect(three.state.reorderTokens).toBe(1)
  expect(three.reorderGained).toBe(1)
  const five = chain(1, [2, 2, 3, 4, 5, 6])
  expect(five.rounds.map(r => r.round)).toEqual([1, 2, 3, 4, 5])
  expect(five.state.reorderTokens).toBe(2)
  const again = chain(2, [2, 2, 3, 4])
  expect(again.state.reorderTokens).toBe(2)
  expect(again.reorderGained).toBe(0)
  const swapped = reorderPreview({ ...again.state, preview: [3, 1, 1, 2, 4], reorderTokens: 2 }, 0, 2)
  expect(swapped.swapped).toBe(true)
  expect(swapped.state.reorderTokens).toBe(1)
  expect(swapped.state.preview).toEqual([1, 1, 3, 2, 4])
})

it('10 顶行有块剩 8 秒切后台 30 秒：返回等待轻触棋盘仍约 8 秒；清空后下次警报重新 20 秒', () => {
  const board = boardWith({ 0: [3, 3, 1, 2, 1, 2, 1], 3: [1] })
  const base = sessionWith({ board, maxNumber: 3, preview: [1, 1, 3, 2, 4] }, { alarm: { active: true, remainingMs: 8000, at: 0 } })
  const hidden = setHidden(base, true, 0)
  expect(hidden.alarm.remainingMs).toBe(8000)
  expect(tick(hidden, 30000).alarm.remainingMs).toBe(8000)
  const shown = setHidden(hidden, false, 30000)
  expect(shown.resumeWaiting).toBe(true)
  expect(shown.alarm.remainingMs).toBe(8000)
  expect(tick(shown, 35000).alarm.remainingMs).toBe(8000)
  const acked = acknowledgeResume(shown, 35000)
  expect(tick(acked, 35001).alarm.remainingMs).toBe(7999)
  // 清空顶行：合并 A 列底部的 3+3 使列高压到 6，顶行清空
  const cleared = submitMove(acked, cell(7, 3), 'right', 35001)
  expect(cleared.phase).toBe('playing')
  expect(cleared.alarm.active).toBe(false)
  expect(topRowOccupied(cleared.game.board)).toBe(false)
  // 下一次无合成移位补行，顶行再次占用 → 新警报重新 20 秒
  const next = submitMove(cleared, cell(7, 4), 'left', 35002)
  expect(next.phase).toBe('playing')
  expect(next.alarm).toEqual({ active: true, remainingMs: 20000, at: 35002 })
})

it('11 顶行剩 12 秒确认危险移位：不覆盖棋盘、不耗预览，进入补行受阻救援', () => {
  const board = boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 3: [1] })
  const base = sessionWith({ board, maxNumber: 2, preview: [3, 1, 1, 2, 4] }, { alarm: { active: true, remainingMs: 12000, at: 0 } })
  expect(previewDirection(base, cell(7, 3), 'right')).toMatchObject({ kind: 'danger', requiresConfirm: true, wouldFail: 'refill-blocked' })
  let s = requestConfirm(base, cell(7, 3), 'right', 100)
  expect(s.phase).toBe('confirm')
  s = confirmMove(s, 200)
  expect(s.phase).toBe('rescue')
  expect(s.game.failReason).toBe('refill-blocked')
  expect(s.game.rowsAdded).toBe(0)
  expect(s.game.preview).toEqual(base.game.preview)
  expect(s.game.board[0]).toEqual(base.game.board[0])
  expect(topRowOccupied(s.game.board)).toBe(true)
  expect(s.rescueUsed).toBe(false)
})

it('12 警报剩 0.1 秒提交有效清顶合成：结算优先，不因后续时间流逝失败', () => {
  const board = boardWith({ 0: [3], 1: [3, 3] })
  const base = sessionWith({ board, maxNumber: 3 }, { alarm: { active: true, remainingMs: 100, at: 0 } })
  const ok = submitMove(base, cell(7, 0), 'right', 50)
  expect(ok.phase).toBe('playing')
  expect(ok.game.score).toBe(3)
  expect(ok.alarm.active).toBe(false)
  expect(tick(ok, 50000).phase).toBe('playing')
  const late = submitMove(base, cell(7, 0), 'right', 100)
  expect(late.phase).toBe('rescue')
  expect(late.game.failReason).toBe('timeout')
  expect(late.game.steps).toBe(0)
})

it('13 救援后退出并重进，再次失败：不能重复救援，直接最终结算', () => {
  const board = boardWith({ 0: [3, 5, 2, 4, 1, 2, 4], 1: [3, 4, 1, 3, 2, 5, 1], 2: [1, 3, 2, 4, 3, 2, 4], 3: [4, 1, 3, 2, 4, 1, 2], 4: [2, 4, 1, 3, 2, 4, 1] })
  const failed = sessionWith({ board, maxNumber: 5, preview: [4, 2, 3, 5, 1], failReason: 'timeout' }, { phase: 'rescue' })
  const rescued = rescueAccept(failed, 100)
  expect(rescued.phase).toBe('playing')
  expect(rescued.rescueUsed).toBe(true)
  const storage = new MemoryStorage()
  const saved = saveProgress(storage, rescued, { gameId: 'g-rescue', savedAt: 100 })
  expect(saved.ok).toBe(true)
  const loaded = loadProgress(storage)
  expect(loaded.status).toBe('ok')
  const restored = deserializeSession(loaded.snapshot!, 5000)
  expect(restored.rescueUsed).toBe(true)
  // 重进后再次失败（以超时触发）→ 直接结算，不再进入救援页
  const secondFail = tick({ ...restored, alarm: { active: true, remainingMs: 100, at: 5000 } }, 5100)
  expect(secondFail.phase).toBe('settled')
  expect(secondFail.game.failReason).toBe('timeout')
  expect(secondFail.rescueUsed).toBe(true)
  const settled = saveProgress(storage, secondFail, { gameId: 'g-rescue', savedAt: 5100 })
  expect(settled.snapshot.restorePage).toBe('results')
})

it('14 连锁结算后强制离开，重进两次：分数、盘面、预览与完成一次结算相同', () => {
  const tutorial = createTutorialGame(1)
  const base = sessionWith({ board: tutorial.board, maxNumber: tutorial.maxNumber })
  const settled = submitMove(base, cell(7, 0), 'right', 0)
  expect(settled.game.score).toBe(11)
  expect(settled.game.steps).toBe(1)
  const storage = new MemoryStorage()
  const saved = saveProgress(storage, settled, { gameId: 'g-anim', savedAt: 10 })
  expect(saved.ok).toBe(true)
  const first = loadProgress(storage)
  const second = loadProgress(storage)
  const r1 = deserializeSession(first.snapshot!, 100)
  const r2 = deserializeSession(second.snapshot!, 200)
  expect(r1.game).toEqual(settled.game)
  expect(r2.game).toEqual(settled.game)
  expect(r1.game.score).toBe(11)
  expect(r1.game.steps).toBe(1)
  expect(r1.game.preview).toEqual(settled.game.preview)
  expect(r1.game.board).toEqual(settled.game.board)
  // 再次保存恢复后的状态不重复计分
  saveProgress(storage, r1, { gameId: 'g-anim', savedAt: 300 })
  const again = loadProgress(storage)
  expect(again.snapshot?.score).toBe(11)
  expect(again.snapshot?.steps).toBe(1)
})

it('15 只剩最后两个相邻 20 合成：收走 21，免费放入预览行，保留得分/进度/救援状态', () => {
  const board = boardWith({ 0: [20], 1: [20] })
  const preview = [3, 1, 1, 2, 4]
  const base = sessionWith({ board, maxNumber: 20, preview, score: 7, steps: 3, reorderTokens: 1 }, { rescueUsed: true })
  const result = submitMove(base, cell(7, 0), 'right', 0)
  expect(result.phase).toBe('playing')
  expect(result.game.score).toBe(107)
  expect(result.game.steps).toBe(4)
  expect(result.game.count21).toBe(1)
  expect(result.game.maxNumber).toBe(21)
  expect(result.rescueUsed).toBe(true)
  expect(result.game.reorderTokens).toBe(1)
  expect(result.game.board[6]).toEqual(preview)
  for (let r = 0; r < 6; r++) expect(result.game.board[r]).toEqual([0, 0, 0, 0, 0])
  const expected = drawPreviewRow(base.game.random, 21)
  expect(result.game.preview).toEqual(expected.row)
  expect(result.game.random).toEqual(expected.state)
})

it('16 断网、小屏、静音、连续操作：本地续玩、预览不遮挡、无声、每次只提交一手', () => {
  // 小屏布局：预览与调序按钮在安全区域内，弹层按钮目标不低于 44
  const small = { width: 320, height: 568, top: 58, bottom: 564, left: 0, right: 320 }
  const board = layout(small)
  const previewY = board.top + 10.22 * board.unit
  expect(previewY + 0.4 * board.unit).toBeLessThanOrEqual(small.bottom)
  expect(board.top + 1.95 * board.unit).toBeGreaterThan(small.top)
  expect(tutorialSkipRect(board).h).toBeGreaterThanOrEqual(44)
  const base = createSession(16, 0)
  const rescueSession: Session = { ...base, phase: 'rescue', game: { ...base.game, failReason: 'timeout' } }
  for (const button of gameButtons(rescueSession, board)) expect(button.h).toBeGreaterThanOrEqual(44)

  // 静音/关闭触感时音频与震动均不触发，缺失平台也静默降级
  const log: string[] = []
  const platform = {
    createInnerAudioContext() {
      const ctx = { src: '', loop: false, volume: 1, playbackRate: 1, play() { log.push('play:' + ctx.src) }, stop() {} }
      return ctx
    },
    vibrateShort() { log.push('vibrate') }
  }
  const muted = createFeedback(platform, { sound: () => false, music: () => false, vibration: () => false, hidden: () => false })
  muted.play('tap'); muted.play('merge'); muted.play('alert'); muted.play('tick'); muted.play('win21')
  muted.syncMusic(); muted.vibrate('light')
  expect(log).toEqual([])
  const noApi = createFeedback(undefined, { sound: () => true, music: () => true, vibration: () => true, hidden: () => false })
  expect(() => { noApi.play('tap'); noApi.syncMusic(); noApi.vibrate() }).not.toThrow()

  // 断网本地续玩：无网络 API，本地存档往返一致
  const storage = new MemoryStorage()
  const game = createNewGame(20261224)
  const session = createSession(20261224, 0)
  expect(saveProgress(storage, session, { gameId: 'g-offline', savedAt: 1 }).ok).toBe(true)
  const loaded = loadProgress(storage)
  expect(loaded.status).toBe('ok')
  expect(deserializeSession(loaded.snapshot!, 100).game).toEqual(game)

  // 连续两次有效输入各只记一步（双指只取第一指由 scripts/smoke.mjs 冒烟覆盖）
  const moves = legalMoves(game.board)
  const m1 = moves.find(m => m.kind === 'merge') ?? moves[0]!
  const step1 = submitMove(session, m1.from, m1.direction, 0)
  expect(step1.game.steps).toBe(1)
  const moves2 = legalMoves(step1.game.board)
  const m2 = moves2.find(m => m.kind === 'merge') ?? moves2[0]!
  const step2 = submitMove(step1, m2.from, m2.direction, 10)
  expect(step2.game.steps).toBe(2)
})
