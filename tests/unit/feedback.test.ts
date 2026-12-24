import { expect, it } from 'vitest'
import { createFeedback, type FeedbackGates, type InnerAudioLike } from '../../src/platform/wechat/feedback'

function fakePlatform(log: string[]) {
  const contexts: { src: string; loop: boolean; volume: number; playbackRate: number; play(): void; stop(): void }[] = []
  const vibrations: string[] = []
  return {
    contexts, vibrations,
    createInnerAudioContext(): InnerAudioLike {
      const ctx = {
        src: '', loop: false, volume: 1, playbackRate: 1,
        play() { log.push('play:' + ctx.src + '@' + ctx.playbackRate) },
        stop() { log.push('stop:' + ctx.src) }
      }
      contexts.push(ctx)
      return ctx
    },
    vibrateShort(options: { type: 'light' | 'medium' | 'heavy' }) {
      vibrations.push(options.type)
      log.push('vibrate:' + options.type)
    }
  }
}

const gates = (over: Partial<FeedbackGates> = {}): FeedbackGates => ({
  sound: () => true, music: () => false, vibration: () => false, hidden: () => false, ...over
})

it('音效按需播放并提高音级，关闭或隐藏时静默', () => {
  const log: string[] = []
  const platform = fakePlatform(log)
  const feedback = createFeedback(platform, gates())
  feedback.play('merge', 1.24)
  expect(platform.contexts).toHaveLength(1)
  expect(log).toContain('play:audio/merge.wav@1.24')
  feedback.play('merge', 9)
  expect(platform.contexts).toHaveLength(1)
  expect(platform.contexts[0]!.playbackRate).toBe(2)

  const quietLog: string[] = []
  const quiet = createFeedback(fakePlatform(quietLog), gates({ sound: () => false }))
  quiet.play('tap')
  expect(quietLog).toEqual([])

  const hiddenLog: string[] = []
  const hidden = createFeedback(fakePlatform(hiddenLog), gates({ hidden: () => true }))
  hidden.play('tap')
  hidden.vibrate('light')
  hidden.syncMusic()
  expect(hiddenLog).toEqual([])
})

it('音乐循环在开启时播放，关闭或停止时停止；缺失平台静默降级', () => {
  const log: string[] = []
  const platform = fakePlatform(log)
  let musicOn = true
  const feedback = createFeedback(platform, gates({ music: () => musicOn }))
  feedback.syncMusic()
  feedback.syncMusic()
  expect(platform.contexts).toHaveLength(1)
  expect(platform.contexts[0]!.loop).toBe(true)
  expect(platform.contexts[0]!.src).toBe('audio/music.wav')
  expect(log.filter(item => item === 'play:audio/music.wav@1')).toHaveLength(1)
  musicOn = false
  feedback.syncMusic()
  expect(log).toContain('stop:audio/music.wav')

  expect(() => {
    const missing = createFeedback(undefined, gates())
    missing.play('tap'); missing.syncMusic(); missing.vibrate(); missing.stopAll()
  }).not.toThrow()
  const broken = createFeedback({ createInnerAudioContext() { throw new Error('no audio') } }, gates())
  expect(() => { broken.play('tap'); broken.syncMusic() }).not.toThrow()
})

it('触感仅在开启时触发，非法输入不震动由调用方控制', () => {
  const log: string[] = []
  const platform = fakePlatform(log)
  const off = createFeedback(platform, gates({ vibration: () => false }))
  off.vibrate('light')
  expect(platform.vibrations).toEqual([])
  const on = createFeedback(platform, gates({ vibration: () => true }))
  on.vibrate('light')
  on.vibrate('medium')
  expect(platform.vibrations).toEqual(['light', 'medium'])
  // 隐藏时停止所有音效与音乐
  const stopLog: string[] = []
  const p2 = fakePlatform(stopLog)
  const fb = createFeedback(p2, gates({ music: () => true }))
  fb.play('tap')
  fb.syncMusic()
  fb.stopAll()
  expect(stopLog.some(item => item.startsWith('stop:audio/tap.wav'))).toBe(true)
  expect(stopLog.some(item => item.startsWith('stop:audio/music.wav'))).toBe(true)
})
