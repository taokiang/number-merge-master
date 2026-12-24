// D1 预期样例，0 表示空格。仅列举预期，不依赖或实现游戏引擎。
export const tutorial = [
  { action: 'start', row6: [0,4,0,0,0], row7: [3,3,2,0,1], pairs: [], steps: 0, score: 0, rowsAdded: 0 },
  { action: 'A7>B7', row6: [0,0,0,0,0], row7: [0,5,2,0,1], pairs: [[3],[4]], steps: 1, score: 11, rowsAdded: 0 },
  { action: 'E7>D7', row6: [0,5,2,1,0], row7: [1,1,3,2,4], pairs: [], steps: 2, score: 11, rowsAdded: 1 },
  { action: 'A7>B7', row6: [0,5,2,1,0], row7: [0,2,3,2,4], pairs: [[1]], steps: 3, score: 12, rowsAdded: 1 }
] as const
export const tutorialPreview = [1,1,3,2,4] as const

// 每个内层数组为同轮各对的合成前数字。
export const scoring = [
  { id: '03', pairs: [[3]], points: 3 },
  { id: '04', pairs: [[2,2],[3]], points: 10 },
  { id: '05', pairs: [[3,4]], points: 7 },
  { id: '06', pairs: [[2],[3]], points: 8 },
  { id: '07', pairs: [[20]], points: 100 },
  { id: '07b', pairs: [[19],[20]], points: 219 },
  { id: '09', pairs: [[2],[3],[4]], points: 20 }
] as const

// 每档首尾 M 与三个区间的闭区间端点，最后一列为各段百分比。
export const previewEdges = [
  [4,  1,2, 3,3, 4,4, 50,30,20],
  [6,  1,2, 3,3, 4,4, 50,30,20],
  [7,  1,2, 3,4, 5,5, 30,50,20],
  [10, 4,5, 6,7, 8,8, 30,50,20],
  [11, 3,5, 6,7, 8,9, 30,45,25],
  [15, 7,9, 10,11, 12,13, 30,45,25],
  [16, 6,9, 10,11, 12,13, 35,45,20],
  [21, 11,14, 15,16, 17,18, 35,45,20]
] as const
