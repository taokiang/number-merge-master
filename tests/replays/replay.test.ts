import { expect, it } from 'vitest'
import { legalMoves } from '../../src/core/input'
import { applyMove, previewMove } from '../../src/game/move'
import { createNewGame } from '../../src/game/state'

it('同种子同操作逐步复现', () => {
  const seed = 20261224
  let state = createNewGame(seed)
  const expected = createNewGame(seed)
  expect(state).toEqual(expected)

  const actions: { from: number; direction: 'up' | 'down' | 'left' | 'right' }[] = []
  const snapshots: string[] = []
  for (let i = 0; i < 15; i++) {
    const moves = legalMoves(state.board)
    expect(moves.length).toBeGreaterThan(0)
    const move = moves[i % moves.length]!
    const result = applyMove(state, move.from, move.direction)
    expect(result).not.toBeNull()
    state = result!.state
    actions.push({ from: move.from, direction: move.direction })
    snapshots.push(JSON.stringify(state))
  }
  expect(state.steps).toBe(15)

  let replay = createNewGame(seed)
  actions.forEach((action, index) => {
    const result = applyMove(replay, action.from, action.direction)
    expect(result).not.toBeNull()
    replay = result!.state
    expect(JSON.stringify(replay), '第 ' + (index + 1) + ' 步').toBe(snapshots[index])
  })
  expect(replay).toEqual(state)
})

it('预判遍历所有合法方向不改变棋盘、分数、步号与随机状态', () => {
  let state = createNewGame(20261224)
  for (let step = 0; step < 8; step++) {
    const before = JSON.stringify(state)
    for (const move of legalMoves(state.board)) {
      expect(previewMove(state, move.from, move.direction)).not.toBeNull()
    }
    expect(JSON.stringify(state)).toBe(before)
    const moves = legalMoves(state.board)
    const chosen = moves[step % moves.length]!
    state = applyMove(state, chosen.from, chosen.direction)!.state
  }
})
