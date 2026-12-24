import { expect, it } from 'vitest'
import { drawBoard, type BoardContext, type Picture } from '../../src/ui/screens/tutorial-board'
import { layout, type Viewport } from '../../src/ui/components/board-layout'

function render(v: Viewport) {
  const trayImage = { width: 474, height: 286 }
  const images = new Map<string, Picture>()
  for (const key of ['background', 'score', 'star', 'trophy', 'empty', 'focus', '1', '2', '3', '4']) {
    images.set(key, { width: 100, height: 100 })
  }
  images.set('background', { width: 863, height: 1823 })
  images.set('tray', trayImage)

  const texts: { text: string; y: number; size: number; lineWidth: number }[] = []
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  const ctx = {
    globalAlpha: 1, fillStyle: '', font: '', textAlign: '', textBaseline: '', strokeStyle: '', lineWidth: 0, lineJoin: '',
    drawImage(image: Picture, ...args: number[]) {
      if (image !== trayImage) return
      expect(args).toHaveLength(8)
      const dx = args[4]!, dy = args[5]!, dw = args[6]!, dh = args[7]!
      left = Math.min(left, dx)
      top = Math.min(top, dy)
      right = Math.max(right, dx + dw)
      bottom = Math.max(bottom, dy + dh)
    },
    fillText(text: string, _x: number, y: number) {
      const size = Number(/^bold (\d+)px/.exec(ctx.font)?.[1])
      texts.push({ text, y, size, lineWidth: ctx.lineWidth })
    },
    strokeText() {}
  } as unknown as BoardContext

  drawBoard(ctx, v, layout(v), images, -1)
  return { texts, tray: { left, top, right, bottom } }
}

for (const v of [
  { width: 320, height: 568, top: 58, bottom: 564, left: 0, right: 320 },
  { width: 390, height: 844, top: 94, bottom: 806, left: 0, right: 390 },
  { width: 430, height: 932, top: 102, bottom: 894, left: 8, right: 420 },
  { width: 768, height: 1024, top: 80, bottom: 993, left: 0, right: 768 }
]) {
  it('底板不遮挡「最大数字 4」与「下一行」 ' + v.width, () => {
    const { texts, tray } = render(v)
    const title = texts.find(t => t.text === '最大数字 4')!
    const next = texts.find(t => t.text === '下一行')!
    const titleBottom = title.y + title.size / 2 + title.lineWidth / 2
    const nextTop = next.y - next.size / 2 - next.lineWidth / 2
    expect(tray.top).toBeGreaterThan(titleBottom)
    expect(tray.bottom).toBeLessThan(nextTop)
    // 底板仍覆盖全部 35 个格子，水平位置不变
    const b = layout(v)
    expect(tray.left).toBeCloseTo(b.cx - 5.67 * b.unit / 2)
    expect(tray.right).toBeCloseTo(b.cx + 5.67 * b.unit / 2)
    expect(tray.top).toBeLessThanOrEqual(b.cells[0]!.y)
    expect(tray.bottom).toBeGreaterThanOrEqual(b.cells[34]!.y + b.cells[34]!.size)
  })
}
