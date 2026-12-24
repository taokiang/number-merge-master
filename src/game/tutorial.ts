import type { Direction } from '../core/input'

// 0=非教学；1、2、3、4 对应四个提示（第 2 步为自动演示，4 个提示共 3 次提交）。
export type TutorialStep = 0 | 1 | 2 | 3 | 4

export const TUTORIAL_PROMPTS: Readonly<Record<1 | 2 | 3 | 4, string>> = {
  1: '把左边的 3 拖到另一个 3 上',
  2: '上面的 4 落下来，又合了一次！',
  3: '把 1 向左挪一格，看看底下会发生什么',
  4: '合成就不用加行。试试把底下两个 1 合起来'
}

export const TUTORIAL_MOVES: Readonly<Record<1 | 3, { readonly from: number; readonly to: number; readonly direction: Direction }>> = {
  1: { from: 30, to: 31, direction: 'right' }, // A7 → B7
  3: { from: 34, to: 33, direction: 'left' } // E7 → D7
}

export const TUTORIAL_FOCUS: Readonly<Record<1 | 2 | 3 | 4, readonly number[]>> = {
  1: [30, 31],
  2: [26, 31],
  3: [34, 33],
  4: [30, 31]
}

export function tutorialAllowsMove(step: TutorialStep, from: number, direction: Direction): boolean {
  if (step === 1) return from === TUTORIAL_MOVES[1].from && direction === TUTORIAL_MOVES[1].direction
  if (step === 3) return from === TUTORIAL_MOVES[3].from && direction === TUTORIAL_MOVES[3].direction
  return step === 4
}
