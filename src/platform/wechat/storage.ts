import type { StorageLike } from '../../game/save'

// 仅本机存储；读写失败不抛出，交由上层提示“当前进度可能无法保存”。
export function createWxStorage(): StorageLike {
  return {
    get(key: string): string | null {
      try {
        const value = wx.getStorageSync(key)
        return typeof value === 'string' && value.length > 0 ? value : null
      } catch {
        return null
      }
    },
    set(key: string, value: string): void {
      wx.setStorageSync(key, value)
    }
  }
}
