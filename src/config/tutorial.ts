// 从第 1 行到第 7 行，0 为空格。
export const initialBoard = [
  ...Array<number>(25).fill(0),
  0, 4, 0, 0, 0,
  3, 3, 2, 0, 1
] as const
export const initialPreview = [1, 1, 3, 2, 4] as const
