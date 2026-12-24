import { expect, it } from 'vitest'
import { previewEdges, scoring, tutorial, tutorialPreview } from '../fixtures/rule-boundaries'

// 校验策划样例的算术与结构；D2 另用真实引擎跑相同输入。
function points(rounds: readonly (readonly number[])[]) {
  return rounds.reduce((sum, pairs, index) =>
    sum + (index + 1) * pairs.reduce((total, n) => total + n * (n === 20 ? 5 : 1), 0), 0)
}

it('教学按三次提交计步，盘面块数、分数和预览消耗一致', () => {
  let score = 0
  let count = 5
  expect(tutorial[2].row7).toEqual(tutorialPreview)
  tutorial.forEach((state, i) => {
    score += points(state.pairs)
    count -= state.pairs.flat().length
    expect(state.steps).toBe(i)
    expect(state.score).toBe(score)
    expect(state.rowsAdded).toBe(i >= 2 ? 1 : 0)
    expect(state.row6).toHaveLength(5)
    expect(state.row7).toHaveLength(5)
    expect([...state.row6, ...state.row7].filter(Boolean)).toHaveLength(count + 5 * state.rowsAdded)
    state.row6.forEach((n, col) => {
      if (n) {
        expect(state.row7[col]).toBeTruthy()
        expect(state.row7[col]).not.toBe(n)
      }
    })
  })
  expect(score).toBe(12)
})

for (const sample of scoring) {
  it('计分样例 ' + sample.id, () => {
    expect(points(sample.pairs)).toBe(sample.points)
  })
}

for (const [m,a,b,c,d,e,f,p,q,r] of previewEdges) {
  it('出数档位 M=' + m, () => {
    const expected = m <= 6 ? [1,2,3,3,4,4,50,30,20]
      : m <= 10 ? [m-6,m-5,m-4,m-3,m-2,m-2,30,50,20]
      : m <= 15 ? [m-8,m-6,m-5,m-4,m-3,m-2,30,45,25]
      : [m-10,m-7,m-6,m-5,m-4,m-3,35,45,20]
    expect([a,b,c,d,e,f,p,q,r]).toEqual(expected)
    expect(p+q+r).toBe(100)
    expect([b+1,d+1]).toEqual([c,e])
  })
}
