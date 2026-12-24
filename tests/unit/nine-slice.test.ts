import { expect, it, vi } from 'vitest'
import { drawNineSlice } from '../../src/ui/components/nine-slice'

type Call = [sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number]

function recorder() {
  const calls: Call[] = []
  const drawImage = vi.fn((_image: {width:number;height:number}, ...args: Call) => { calls.push(args) })
  return { calls, ctx: { drawImage } }
}

it('九宫格四角等比例保留，边与中间拉伸并完整铺满', () => {
  const { calls, ctx } = recorder()
  const image = { width: 474, height: 286 }
  drawNineSlice(ctx, image, 10, 20, 340, 480, 52, 18)

  expect(calls).toHaveLength(9)
  for (const [sx, sy, sw, sh, dx, dy, dw, dh] of calls) {
    expect(sw).toBeGreaterThan(0)
    expect(sh).toBeGreaterThan(0)
    expect(sx).toBeGreaterThanOrEqual(0)
    expect(sy).toBeGreaterThanOrEqual(0)
    expect(sx + sw).toBeLessThanOrEqual(image.width)
    expect(sy + sh).toBeLessThanOrEqual(image.height)
    expect(dx).toBeGreaterThanOrEqual(10)
    expect(dy).toBeGreaterThanOrEqual(20)
    expect(dx + dw).toBeLessThanOrEqual(350)
    expect(dy + dh).toBeLessThanOrEqual(500)
  }

  // 四个角在目标中都是 18×18 的正方形，不会被拉成椭圆
  for (const index of [0, 2, 6, 8]) {
    expect(calls[index]![6]).toBe(18)
    expect(calls[index]![7]).toBe(18)
  }
  // 上、左中段拉伸到剩余宽度和高度
  expect(calls[1]![6]).toBe(340 - 36)
  expect(calls[3]![7]).toBe(480 - 36)
  // 九块面积之和等于目标矩形面积，无重叠无缺口
  const area = calls.reduce((sum, call) => sum + call[6] * call[7], 0)
  expect(area).toBeCloseTo(340 * 480)
})

it('圆角尺寸超过一半时自动收敛，不越界', () => {
  const { calls, ctx } = recorder()
  drawNineSlice(ctx, { width: 100, height: 80 }, 0, 0, 20, 10, 80, 80)
  for (const [, , , , dx, dy, dw, dh] of calls) {
    expect(dx).toBeGreaterThanOrEqual(0)
    expect(dy).toBeGreaterThanOrEqual(0)
    expect(dx + dw).toBeLessThanOrEqual(20.0000001)
    expect(dy + dh).toBeLessThanOrEqual(10.0000001)
  }
  const area = calls.reduce((sum, call) => sum + call[6] * call[7], 0)
  expect(area).toBeCloseTo(200)
})
