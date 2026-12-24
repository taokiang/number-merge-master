import { describe, expect, it, vi } from 'vitest'
import { drawStartup } from '../../src/platform/wechat/startup'

describe('启动画面', () => {
  it.each([[320, 568], [390, 844]] as const)('使用画布尺寸 %i × %i', (w, h) => {
    const ctx = { fillStyle: '', font: '', textAlign: '', fillRect: vi.fn(), fillText: vi.fn() }
    drawStartup(ctx, w, h)
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, w, h)
    expect(ctx.fillText).toHaveBeenCalledWith('数字合成大师', w / 2, h / 2)
    expect(ctx.textAlign).toBe('center')
  })
})
