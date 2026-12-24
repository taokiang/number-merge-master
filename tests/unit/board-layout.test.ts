import { expect, it } from 'vitest'
import { layout, hitCell } from '../../src/ui/components/board-layout'
import { initialBoard, initialPreview } from '../../src/config/tutorial'
import { tutorial, tutorialPreview } from '../fixtures/rule-boundaries'

it('初始棋盘和预览与教学基线一致', () => {
  expect(initialBoard).toEqual([...Array(25).fill(0), ...tutorial[0].row6, ...tutorial[0].row7])
  expect(initialPreview).toEqual(tutorialPreview)
})

for (const v of [
  { width:320, height:568, top:58, bottom:564, left:0, right:320 },
  { width:390, height:844, top:94, bottom:806, left:0, right:390 },
  { width:430, height:932, top:102, bottom:894, left:8, right:420 },
  { width:768, height:1024, top:80, bottom:993, left:0, right:768 }
]) {
  it('安全区、格间距和 35 格命中 ' + v.width, () => {
    const b = layout(v)
    expect(b.cells).toHaveLength(35)
    for (const [i, cell] of b.cells.entries()) {
      const {x,y,size} = cell
      expect(x).toBeGreaterThanOrEqual(v.left)
      expect(x+size).toBeLessThanOrEqual(v.right)
      expect(y).toBeGreaterThanOrEqual(v.top)
      expect(y+size).toBeLessThanOrEqual(v.bottom)
      expect(hitCell(b,x+size/2,y+size/2)).toBe(i)
      expect(hitCell(b,x,y)).toBe(i)
      expect(hitCell(b,x+size,y)).toBe(-1)
      expect(hitCell(b,x,y+size)).toBe(-1)
      expect(hitCell(b,x+(size+b.unit)/2,y)).toBe(-1)
    }
    expect(hitCell(b,b.cx,b.top+10.22*b.unit)).toBe(-1)
    expect(hitCell(b,-1,-1)).toBe(-1)
  })
}
