export type SoundKey = 'tap' | 'merge' | 'addrow' | 'alert' | 'tick' | 'win21'
export type HapticKind = 'light' | 'medium' | 'heavy'

export interface InnerAudioLike {
  src: string
  loop: boolean
  volume: number
  playbackRate: number
  play(): void
  stop(): void
}

export interface FeedbackPlatform {
  createInnerAudioContext?: () => InnerAudioLike
  vibrateShort?: (options: { type: HapticKind }) => void
}

export interface FeedbackGates {
  sound(): boolean
  music(): boolean
  vibration(): boolean
  hidden(): boolean
}

export interface Feedback {
  play(key: SoundKey, rate?: number): void
  syncMusic(): void
  stopMusic(): void
  stopAll(): void
  vibrate(kind?: HapticKind): void
}

// 音频与触感均为可选能力：API 缺失、调用失败或被偏好关闭时静默降级，不阻塞单机对局。
export function createFeedback(platform: FeedbackPlatform | undefined, gates: FeedbackGates): Feedback {
  const effects = new Map<string, InnerAudioLike>()
  let music: InnerAudioLike | null = null
  let musicPlaying = false

  function effectContext(key: SoundKey): InnerAudioLike | null {
    const existing = effects.get(key)
    if (existing) return existing
    if (!platform || typeof platform.createInnerAudioContext !== 'function') return null
    try {
      const context = platform.createInnerAudioContext()
      context.src = 'audio/' + key + '.wav'
      context.loop = false
      context.volume = 0.7
      effects.set(key, context)
      return context
    } catch { return null }
  }

  function stopMusic() {
    if (!music) return
    try { music.stop() } catch {}
    musicPlaying = false
  }

  function stopAll() {
    for (const context of effects.values()) {
      try { context.stop() } catch {}
    }
    stopMusic()
  }

  function play(key: SoundKey, rate = 1) {
    if (gates.hidden() || !gates.sound()) return
    const context = effectContext(key)
    if (!context) return
    try {
      context.stop()
      context.playbackRate = Math.max(0.5, Math.min(2, rate))
      context.play()
    } catch {}
  }

  function syncMusic() {
    if (gates.hidden() || !gates.music()) { stopMusic(); return }
    if (!platform || typeof platform.createInnerAudioContext !== 'function') return
    try {
      if (!music) {
        music = platform.createInnerAudioContext()
        music.src = 'audio/music.wav'
        music.loop = true
        music.volume = 0.3
        music.playbackRate = 1
      }
      if (!musicPlaying) {
        music.play()
        musicPlaying = true
      }
    } catch { musicPlaying = false }
  }

  function vibrate(kind: HapticKind = 'light') {
    if (gates.hidden() || !gates.vibration()) return
    if (!platform || typeof platform.vibrateShort !== 'function') return
    try { platform.vibrateShort({ type: kind }) } catch {}
  }

  return { play, syncMusic, stopMusic, stopAll, vibrate }
}
