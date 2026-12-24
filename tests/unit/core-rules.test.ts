import { expect, it } from 'vitest'
import { boardMax, compactBoard, countTiles, emptyBoard, isBoardEmpty, topRowOccupied } from '../../src/core/board'
import { directionFromDrag, hasLegalMove, legalMoves, targetOf } from '../../src/core/input'
import { mergeColumns } from '../../src/core/merge'
import { randomInt, seedRandom } from '../../src/core/rng'
import { scorePairs } from '../../src/core/score'
import { drawPreviewRow, effectiveM, previewProbabilities, previewSegments } from '../../src/core/spawn'
import { previewEdges, scoring } from '../fixtures/rule-boundaries'

const cell = (row: number, col: number) => (row - 1) * 5 + col

it('固定种子随机源可复现且范围正确', () => {
  let a = seedRandom(20261224)
  let b = seedRandom(20261224)
  for (let i = 0; i < 20; i++) {
    const ra = randomInt(a, 1, 4)
    const rb = randomInt(b, 1, 4)
    expect(ra.value).toBe(rb.value)
    expect(ra.value).toBeGreaterThanOrEqual(1)
    expect(ra.value).toBeLessThanOrEqual(4)
    a = ra.state
    b = rb.state
  }
  expect(seedRandom(0).state).not.toBe(0)
  expect(seedRandom(1).state).not.toBe(seedRandom(2).state)
})

it('拖动判定：严格超过 35% 主轴且横纵相等不选', () => {
  expect(directionFromDrag(35, 0, 100)).toBeNull()
  expect(directionFromDrag(30, 30, 100)).toBeNull()
  expect(directionFromDrag(36, 36, 100)).toBeNull()
  expect(directionFromDrag(0, 0, 100)).toBeNull()
  expect(directionFromDrag(36, 20, 100)).toBe('right')
  expect(directionFromDrag(-36, 20, 100)).toBe('left')
  expect(directionFromDrag(20, -36, 100)).toBe('up')
  expect(directionFromDrag(20, 36, 100)).toBe('down')
})

it('相邻目标：同数四向可合成，空格只能左右移入', () => {
  const board = emptyBoard()
  board[6] = [3, 3, 2, 0, 1] // A7..E7
  board[5] = [0, 3, 0, 0, 0] // B6=3
  expect(targetOf(board, cell(7, 0), 'right')).toEqual({ to: cell(7, 1), kind: 'merge' })
  expect(targetOf(board, cell(7, 1), 'up')).toEqual({ to: cell(6, 1), kind: 'merge' })
  expect(targetOf(board, cell(7, 2), 'right')).toEqual({ to: cell(7, 3), kind: 'shift' })
  expect(targetOf(board, cell(7, 1), 'left')).toEqual({ to: cell(7, 0), kind: 'merge' })
  expect(targetOf(board, cell(7, 2), 'left')).toBeNull() // 2 与 3 异数
  expect(targetOf(board, cell(7, 0), 'up')).toBeNull() // 向上空格不能移
  expect(targetOf(board, cell(7, 0), 'left')).toBeNull() // 出界
  expect(targetOf(board, cell(1, 0), 'up')).toBeNull()
  expect(targetOf(board, cell(7, 3), 'right')).toBeNull() // 空格不能作为起点
  expect(targetOf(board, 99, 'right')).toBeNull()
})

it('死局枚举：填满交替盘无合法步，移除 A1 后 B1 可左移', () => {
  const dead = emptyBoard()
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 5; c++) dead[r]![c] = (r + c) % 2 === 0 ? 1 : 2
  }
  expect(hasLegalMove(dead)).toBe(false)
  expect(legalMoves(dead)).toEqual([])
  dead[0]![0] = 0
  expect(hasLegalMove(dead)).toBe(true)
  expect(legalMoves(dead)).toEqual([{ from: cell(1, 1), to: cell(1, 0), direction: 'left', kind: 'shift' }])
})

it('危险移位仍算合法步，不能提前判无路', () => {
  const board = emptyBoard()
  for (let r = 0; r < 7; r++) board[r]![0] = r % 2 === 0 ? 1 : 2 // A 列满且纵向交替
  board[6]![3] = 1 // D7=1，可左右移入空格
  expect(hasLegalMove(board)).toBe(true)
  expect(targetOf(board, cell(7, 3), 'right')).toEqual({ to: cell(7, 4), kind: 'shift' })
})

it('计分样例与规则边界一致', () => {
  for (const sample of scoring) {
    const total = sample.pairs.reduce((sum, pairs, index) => sum + scorePairs(pairs, index + 1), 0)
    expect(total, '样例 ' + sample.id).toBe(sample.points)
  }
})

it('纵向合成：从下往上配对、每块每轮一次、21 当轮收走', () => {
  const column = (bottomUp: readonly number[]) => {
    const board = emptyBoard()
    bottomUp.forEach((value, i) => { board[6 - i]![0] = value })
    return board
  }
  const three = mergeColumns(column([2, 2, 2]))
  expect(three.pairs).toEqual([2])
  expect([three.board[6]![0], three.board[5]![0]]).toEqual([3, 2])

  const four = mergeColumns(column([2, 2, 2, 2]))
  expect(four.pairs).toEqual([2, 2])
  expect([four.board[6]![0], four.board[5]![0]]).toEqual([3, 3])

  const twenty = mergeColumns(column([20, 20]))
  expect(twenty.pairs).toEqual([20])
  expect(twenty.results).toEqual([21])
  expect(twenty.collected21).toBe(1)
  expect(isBoardEmpty(twenty.board)).toBe(true)

  const chain = mergeColumns(column([19, 19, 20]))
  expect(chain.pairs).toEqual([19])
  expect([chain.board[6]![0], chain.board[5]![0]]).toEqual([20, 20])
})

it('压实与棋盘统计', () => {
  const board = emptyBoard()
  board[0]![0] = 7
  board[4]![0] = 3
  board[6]![1] = 5
  const compact = compactBoard(board)
  expect([compact[6]![0], compact[5]![0]]).toEqual([3, 7]) // 自底向上 3、7
  expect(compact[6]![1]).toBe(5)
  expect(countTiles(compact)).toBe(3)
  expect(boardMax(compact)).toBe(7)
  expect(isBoardEmpty(emptyBoard())).toBe(true)
  expect(topRowOccupied(compact)).toBe(false)
  compact[0]![0] = 1
  expect(topRowOccupied(compact)).toBe(true)
})

it('出数权重四档与边界样例一致', () => {
  for (const [m, a, b, c, d, e, f, p, q, r] of previewEdges) {
    const s = previewSegments(m)
    expect(s.map(seg => [seg.min, seg.max, seg.percent]).flat(), 'M=' + m)
      .toEqual([a, b, p, c, d, q, e, f, r])
  }
  const m10 = Object.fromEntries(previewProbabilities(10).map(item => [item.value, item.percent]))
  expect(m10).toEqual({ 4: 15, 5: 15, 6: 25, 7: 25, 8: 20 })
  expect(effectiveM(1)).toBe(4)
  expect(effectiveM(30)).toBe(21)
})

it('下一行每格独立落在当前档位区间且同种子可复现', () => {
  for (const m of [4, 6, 7, 10, 11, 15, 16, 21]) {
    const segments = previewSegments(m)
    for (let seed = 1; seed <= 20; seed++) {
      const drawn = drawPreviewRow(seedRandom(seed), m)
      const again = drawPreviewRow(seedRandom(seed), m)
      expect(drawn.row).toEqual(again.row)
      expect(drawn.state).toEqual(again.state)
      expect(drawn.row).toHaveLength(5)
      for (const value of drawn.row) {
        expect(segments.some(seg => value >= seg.min && value <= seg.max)).toBe(true)
      }
    }
  }
})
