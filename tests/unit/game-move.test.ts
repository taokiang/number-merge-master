import { expect, it } from 'vitest'
import { boardMax, emptyBoard, topRowOccupied } from '../../src/core/board'
import { hasLegalMove } from '../../src/core/input'
import { drawPreviewRow } from '../../src/core/spawn'
import { applyMove, previewMove } from '../../src/game/move'
import { createNewGame, createTutorialGame, reorderPreview, type GameState } from '../../src/game/state'
import { tutorial, tutorialPreview } from '../fixtures/rule-boundaries'

const cell = (row: number, col: number) => (row - 1) * 5 + col

// cols 用列号 -> 自底向上数值构造盘面。
function boardWith(cols: Record<number, readonly number[]>): number[][] {
  const board = emptyBoard()
  for (const key of Object.keys(cols)) {
    const col = Number(key)
    const values = cols[col]!
    for (let i = 0; i < values.length; i++) board[6 - i]![col] = values[i]!
  }
  return board
}

function fixture(board: readonly (readonly number[])[], preview: readonly number[], extra: Partial<GameState> = {}): GameState {
  const base = createTutorialGame(1)
  return { ...base, board, preview: [...preview], maxNumber: boardMax(board), ...extra }
}

it('普通开局：两行 1–4、同列不同、第 6 行至少一对同数、0 分 0 调序', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const game = createNewGame(seed)
    expect(game.score).toBe(0)
    expect(game.reorderTokens).toBe(0)
    expect(game.failReason).toBeNull()
    for (let r = 0; r < 5; r++) expect(game.board[r]).toEqual([0, 0, 0, 0, 0])
    const above = game.board[5]!
    const bottom = game.board[6]!
    for (let c = 0; c < 5; c++) {
      expect(bottom[c]).toBeGreaterThanOrEqual(1)
      expect(bottom[c]).toBeLessThanOrEqual(4)
      expect(above[c]).toBeGreaterThanOrEqual(1)
      expect(above[c]).toBeLessThanOrEqual(4)
      expect(above[c]).not.toBe(bottom[c])
    }
    expect(above.some((v, i) => i > 0 && v === above[i - 1])).toBe(true)
    expect(hasLegalMove(game.board)).toBe(true)
    expect(game.preview).toHaveLength(5)
    expect(createNewGame(seed)).toEqual(game)
  }
})

it('教学轨迹：三次提交共 12 分、最高 2 连锁、仅补 1 行', () => {
  let state = createTutorialGame()
  expect([state.board[5], state.board[6]]).toEqual([tutorial[0].row6, tutorial[0].row7])
  expect(state.preview).toEqual(tutorialPreview)

  const s1 = applyMove(state, cell(7, 0), 'right')!
  expect(s1.state.board[5]).toEqual(tutorial[1].row6)
  expect(s1.state.board[6]).toEqual(tutorial[1].row7)
  expect(s1.rounds.map(r => r.pairs)).toEqual([[3], [4]])
  expect(s1.rounds.map(r => r.round)).toEqual([1, 2])
  expect(s1.state.score).toBe(11)
  expect(s1.state.steps).toBe(1)
  expect(s1.state.rowsAdded).toBe(0)
  expect(s1.state.preview).toEqual(tutorialPreview)
  expect(s1.state.maxNumber).toBe(5)

  const s2 = applyMove(s1.state, cell(7, 4), 'left')!
  expect(s2.state.board[5]).toEqual(tutorial[2].row6)
  expect(s2.state.board[6]).toEqual(tutorial[2].row7)
  expect(s2.state.board[6]).toEqual([...tutorialPreview])
  expect(s2.state.preview).not.toEqual(tutorialPreview)
  expect(s2.gained).toBe(0)
  expect(s2.state.score).toBe(11)
  expect(s2.state.steps).toBe(2)
  expect(s2.state.rowsAdded).toBe(1)
  const previewAfterRefill = s2.state.preview

  const s3 = applyMove(s2.state, cell(7, 0), 'right')!
  expect(s3.state.board[5]).toEqual(tutorial[3].row6)
  expect(s3.state.board[6]).toEqual(tutorial[3].row7)
  expect(s3.state.preview).toEqual(previewAfterRefill)
  expect(s3.rounds.map(r => r.pairs)).toEqual([[1]])
  expect(s3.state.score).toBe(12)
  expect(s3.state.steps).toBe(3)
  expect(s3.state.maxChain).toBe(2)
  expect(s3.state.rowsAdded).toBe(1)
  expect(s3.state.failReason).toBeNull()
  state = s3.state
  expect(state).toBeDefined()
})

it('03 横移后上方同数落下合成：得 3 分、免补行', () => {
  const state = fixture(boardWith({ 0: [3, 1, 3] }), [2, 2, 2, 2, 2])
  const res = applyMove(state, cell(6, 0), 'right')!
  expect(res.rounds).toEqual([{ round: 1, pairs: [3], points: 3 }])
  expect(res.state.score).toBe(3)
  expect(res.penaltyRows).toBe(0)
  expect(res.state.rowsAdded).toBe(0)
  expect(res.state.preview).toEqual(state.preview)
  expect(res.state.random).toEqual(state.random)
  expect(res.state.board[6]![0]).toBe(4)
  expect(res.state.board[6]![1]).toBe(1)
})

it('04 同列四块 2 同时进入压实：两轮后剩 4，共 10 分', () => {
  const state = fixture(boardWith({ 0: [2, 2, 2, 2], 3: [1] }), [1, 1, 1, 1, 1])
  const res = applyMove(state, cell(7, 3), 'right')!
  expect(res.rounds.map(r => r.pairs)).toEqual([[2, 2], [3]])
  expect(res.rounds.map(r => r.points)).toEqual([4, 6])
  expect(res.gained).toBe(10)
  expect(res.state.board[6]![0]).toBe(4)
  expect(res.state.board[5]![0]).toBe(0)
  expect(res.state.rowsAdded).toBe(0)
})

it('05 同轮两列分别配对 3 与 4：共 7 分、最高 1 轮', () => {
  const state = fixture(boardWith({ 0: [3, 3], 1: [4, 4], 3: [1] }), [1, 1, 1, 1, 1])
  const res = applyMove(state, cell(7, 3), 'right')!
  expect(res.rounds).toEqual([{ round: 1, pairs: [3, 4], points: 7 }])
  expect(res.rounds).toHaveLength(1)
  expect(res.state.maxChain).toBe(1)
  expect(res.state.board[6]![0]).toBe(4)
  expect(res.state.board[6]![1]).toBe(5)
})

it('06 无合成移位补行后连锁：2+6=8 分，只补一行只消耗一次预览', () => {
  const state = fixture(boardWith({ 0: [2, 3], 2: [1] }), [2, 4, 4, 4, 4])
  const res = applyMove(state, cell(7, 2), 'right')!
  expect(res.rounds.map(r => r.pairs)).toEqual([[2], [3]])
  expect(res.rounds.map(r => r.points)).toEqual([2, 6])
  expect(res.gained).toBe(8)
  expect(res.penaltyRows).toBe(1)
  expect(res.state.rowsAdded).toBe(1)
  expect(res.state.board[6]).toEqual([4, 4, 4, 4, 4])
  expect(res.state.board[5]).toEqual([0, 0, 0, 1, 0])
  expect(res.state.maxNumber).toBe(4)
  const drawn = drawPreviewRow(state.random, res.state.maxNumber)
  expect(res.state.preview).toEqual(drawn.row)
  expect(res.state.random).toEqual(drawn.state)
})

it('07 20 与 20 第 1 轮合成：+100 收走 21，空盘免费补一行', () => {
  const state = fixture(boardWith({ 0: [20, 20] }), [1, 1, 3, 2, 4])
  const res = applyMove(state, cell(6, 0), 'down')!
  expect(res.rounds).toEqual([{ round: 1, pairs: [20], points: 100 }])
  expect(res.gained).toBe(100)
  expect(res.state.count21).toBe(1)
  expect(res.state.maxNumber).toBe(21)
  expect(res.state.rowsAdded).toBe(0)
  expect(res.emptyRefill).toBe(true)
  expect(res.state.board[6]).toEqual([1, 1, 3, 2, 4])
  const drawn = drawPreviewRow(state.random, 21)
  expect(res.state.preview).toEqual(drawn.row)
  expect(res.state.random).toEqual(drawn.state)
  for (const value of res.state.preview) {
    expect(value).toBeGreaterThanOrEqual(11)
    expect(value).toBeLessThanOrEqual(18)
  }
})

it('07b 19+19 再与上方 20 连锁：19+200=219 并收走 21', () => {
  const state = fixture(boardWith({ 0: [19, 19, 20], 3: [1] }), [1, 1, 1, 1, 1])
  const res = applyMove(state, cell(7, 3), 'right')!
  expect(res.rounds.map(r => r.pairs)).toEqual([[19], [20]])
  expect(res.rounds.map(r => r.points)).toEqual([19, 200])
  expect(res.gained).toBe(219)
  expect(res.state.count21).toBe(1)
  expect(res.state.maxNumber).toBe(21)
  expect(res.state.board[6]).toEqual([0, 0, 0, 0, 1])
})

it('08 M 从 10 升至 11：旧预览不变，下次出数在 3–9', () => {
  const state = fixture(boardWith({ 0: [10, 10] }), [4, 5, 6, 7, 8], { maxNumber: 10 })
  const res = applyMove(state, cell(6, 0), 'down')!
  expect(res.gained).toBe(10)
  expect(res.state.maxNumber).toBe(11)
  expect(res.state.preview).toEqual([4, 5, 6, 7, 8])
  for (let seed = 1; seed <= 20; seed++) {
    const next = drawPreviewRow(state.random, res.state.maxNumber)
    for (const value of next.row) {
      expect(value).toBeGreaterThanOrEqual(3)
      expect(value).toBeLessThanOrEqual(9)
    }
  }
})

it('09 达到 3/5/3 轮：调序库存 1、2、2；异数交换扣 1', () => {
  const chainMove = (tokens: number, bottomUp: readonly number[]) => {
    const state = fixture(boardWith({ 0: bottomUp, 3: [1] }), [3, 1, 1, 2, 4], { reorderTokens: tokens })
    return applyMove(state, cell(7, 3), 'right')!
  }
  const three = chainMove(0, [2, 2, 3, 4])
  expect(three.rounds.map(r => r.round)).toEqual([1, 2, 3])
  expect(three.state.reorderTokens).toBe(1)
  expect(three.reorderGained).toBe(1)

  const five = chainMove(1, [2, 2, 3, 4, 5, 6])
  expect(five.rounds.map(r => r.round)).toEqual([1, 2, 3, 4, 5])
  expect(five.state.reorderTokens).toBe(2)
  expect(five.reorderGained).toBe(1)

  const capped = chainMove(2, [2, 2, 3, 4])
  expect(capped.rounds).toHaveLength(3)
  expect(capped.state.reorderTokens).toBe(2)
  expect(capped.reorderGained).toBe(0)

  const state = fixture(emptyBoard(), [3, 1, 1, 2, 4], { reorderTokens: 2 })
  const swapped = reorderPreview(state, 0, 2)
  expect(swapped).toMatchObject({ swapped: true, spent: 1, reason: 'ok' })
  expect(swapped.state.preview).toEqual([1, 1, 3, 2, 4])
  expect(swapped.state.reorderTokens).toBe(1)
  expect(reorderPreview(state, 1, 1)).toMatchObject({ swapped: false, spent: 0, reason: 'same-position' })
  expect(reorderPreview(state, 1, 2)).toMatchObject({ swapped: false, spent: 0, reason: 'same-value' })
  expect(reorderPreview({ ...state, reorderTokens: 0 }, 0, 2)).toMatchObject({ swapped: false, spent: 0, reason: 'no-tokens' })
  expect(swapped.state.steps).toBe(state.steps)
  expect(swapped.state.random).toEqual(state.random)
  expect(swapped.state.board).toEqual(state.board)
  expect(swapped.state.score).toBe(state.score)
})

it('预判分类：可合成 / 将加一行 / 会触顶，且不改动正式状态', () => {
  const tutorialState = createTutorialGame()
  const snapshot = JSON.stringify(tutorialState)
  const merge = previewMove(tutorialState, cell(7, 0), 'right')!
  expect(merge).toMatchObject({ kind: 'merge', requiresConfirm: false, gained: 11 })
  const addRow = previewMove(tutorialState, cell(7, 4), 'left')!
  expect(addRow).toMatchObject({ kind: 'add-row', requiresConfirm: false, gained: 0 })

  const s06 = fixture(boardWith({ 0: [2, 3], 2: [1] }), [2, 4, 4, 4, 4])
  const chained = previewMove(s06, cell(7, 2), 'right')!
  expect(chained).toMatchObject({ kind: 'add-row', requiresConfirm: false, gained: 8 })

  const blocked = fixture(boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 3: [1] }), [1, 1, 1, 1, 1])
  const blockedPreview = previewMove(blocked, cell(7, 3), 'right')!
  expect(blockedPreview).toMatchObject({ kind: 'danger', requiresConfirm: true, wouldFail: 'refill-blocked' })

  const rows = [
    [0, 0, 0, 0, 0],
    [1, 2, 1, 2, 0],
    [2, 1, 2, 1, 0],
    [1, 2, 1, 2, 0],
    [2, 1, 2, 1, 0],
    [1, 2, 1, 2, 0],
    [2, 1, 2, 2, 1]
  ]
  const transition = fixture(rows, [1, 1, 3, 2, 4])
  expect(topRowOccupied(transition.board)).toBe(false)
  const danger = previewMove(transition, cell(6, 3), 'right')!
  expect(danger).toMatchObject({ kind: 'danger', requiresConfirm: true })
  expect(previewMove(tutorialState, cell(7, 0), 'left')).toBeNull()
  expect(JSON.stringify(tutorialState)).toBe(snapshot)
})

it('补行受阻：保留移位、不消耗预览、记 1 步并判负', () => {
  const state = fixture(boardWith({ 0: [1, 2, 1, 2, 1, 2, 1], 3: [1] }), [2, 2, 2, 2, 2])
  const res = applyMove(state, cell(7, 3), 'right')!
  expect(res.refillBlocked).toBe(true)
  expect(res.failReason).toBe('refill-blocked')
  expect(res.state.failReason).toBe('refill-blocked')
  expect(res.state.steps).toBe(1)
  expect(res.gained).toBe(0)
  expect(res.state.preview).toEqual(state.preview)
  expect(res.state.random).toEqual(state.random)
  expect(res.state.rowsAdded).toBe(0)
  expect(res.state.board[6]![4]).toBe(1)
  expect(topRowOccupied(res.state.board)).toBe(true)
  expect(applyMove(res.state, cell(7, 0), 'right')).toBeNull()
})

it('结算后无合法步判 no-moves（补行受阻优先）', () => {
  const board = emptyBoard()
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) board[r]![c] = (r + c) % 2 === 0 ? 1 : 2
  }
  board[5] = [20, 20, 20, 20, 20]
  board[6] = [20, 20, 20, 20, 20]
  const state = fixture(board, [1, 1, 1, 1, 1])
  const res = applyMove(state, cell(6, 0), 'down')!
  expect(res.rounds[0]).toMatchObject({ round: 1, pairs: [20], points: 100 })
  expect(res.rounds[1]).toMatchObject({ round: 2, pairs: [20, 20, 20, 20], points: 800 })
  expect(res.gained).toBe(900)
  expect(res.state.count21).toBe(5)
  expect(res.state.maxNumber).toBe(21)
  expect(res.emptyRefill).toBe(false)
  expect(res.state.failReason).toBe('no-moves')
  expect(hasLegalMove(res.state.board)).toBe(false)
})
