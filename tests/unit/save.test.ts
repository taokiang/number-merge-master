import { expect, it } from 'vitest'
import { RULES } from '../../src/config/rules'
import {
  DEFAULT_PREFERENCES, DEFAULT_RECORDS, SAVE_KEYS, deserializeSession, loadPreferences, loadProgress,
  loadRecords, mergeRecords, savePreferences, saveProgress, saveRecords, serializeSession, type StorageLike
} from '../../src/game/save'
import { acknowledgeResume, createSession, pauseSession, tick, type Session } from '../../src/game/session'

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>()
  failSet = false
  get(key: string): string | null {
    return this.data.get(key) ?? null
  }
  set(key: string, value: string): void {
    if (this.failSet) throw new Error('存储写入失败')
    this.data.set(key, value)
  }
}

function sampleSession(): Session {
  const base = createSession(20261224, 0)
  return {
    ...base,
    game: {
      ...base.game,
      score: 17,
      steps: 4,
      maxNumber: 5,
      maxChain: 2,
      count21: 1,
      reorderTokens: 1,
      rowsAdded: 1
    },
    bestScore: 30,
    rescueUsed: true,
    alarm: { active: true, remainingMs: 12345, at: 0 }
  }
}

it('快照往返保留全部持久化字段，恢复后等待轻触再计时', () => {
  const session = sampleSession()
  const snapshot = serializeSession(session, { gameId: 'g-test', seq: 3, savedAt: 1000 })
  expect(snapshot).toMatchObject({
    formatVersion: 1,
    rulesVersion: RULES.version,
    gameId: 'g-test',
    seq: 3,
    savedAt: 1000,
    restorePage: 'game',
    tutorialProgress: 0,
    phase: 'playing',
    score: 17,
    steps: 4,
    maxNumber: 5,
    maxChain: 2,
    count21: 1,
    reorderTokens: 1,
    rowsAdded: 1,
    failReason: null,
    rescueUsed: true,
    bestScore: 30,
    alarmActive: true,
    alarmRemainingMs: 12345
  })
  expect(snapshot.board).toEqual(session.game.board)
  expect(snapshot.preview).toEqual(session.game.preview)
  expect(snapshot.random).toEqual(session.game.random)

  const restored = deserializeSession(snapshot, 5000)
  expect(restored.game).toEqual(session.game)
  expect(restored.phase).toBe('playing')
  expect(restored.pending).toBeNull()
  expect(restored.rescueUsed).toBe(true)
  expect(restored.bestScore).toBe(30)
  expect(restored.alarm).toEqual({ active: true, remainingMs: 12345, at: 5000 })
  expect(restored.paused).toBe(false)
  expect(restored.resumeWaiting).toBe(true)
  expect(restored.hidden).toBe(false)

  expect(tick(restored, 99999).alarm.remainingMs).toBe(12345)
  const acked = acknowledgeResume(restored, 99999)
  expect(acked.resumeWaiting).toBe(false)
  expect(tick(acked, 100000).alarm.remainingMs).toBe(12344)
})

it('确认阶段按对局页保存；救援/结算恢复各自页面', () => {
  const base = sampleSession()
  const confirm = { ...base, phase: 'confirm' as const, pending: { from: 0, direction: 'right' as const } }
  const snapConfirm = serializeSession(confirm, { gameId: 'g', seq: 1, savedAt: 0 })
  expect(snapConfirm.phase).toBe('playing')
  expect(snapConfirm.restorePage).toBe('game')
  expect(deserializeSession(snapConfirm, 0).phase).toBe('playing')
  expect(deserializeSession(snapConfirm, 0).pending).toBeNull()

  const rescue = { ...base, phase: 'rescue' as const, alarm: { active: false, remainingMs: 0, at: 0 }, game: { ...base.game, failReason: 'timeout' as const } }
  const snapRescue = serializeSession(rescue, { gameId: 'g', seq: 2, savedAt: 0 })
  expect(snapRescue.restorePage).toBe('rescue')
  const restoredRescue = deserializeSession(snapRescue, 0)
  expect(restoredRescue.phase).toBe('rescue')
  expect(restoredRescue.resumeWaiting).toBe(false)
  expect(restoredRescue.game.failReason).toBe('timeout')

  const settled = { ...base, phase: 'settled' as const, alarm: { active: false, remainingMs: 0, at: 0 } }
  const snapSettled = serializeSession(settled, { gameId: 'g', seq: 3, savedAt: 0 })
  expect(snapSettled.restorePage).toBe('results')
  expect(deserializeSession(snapSettled, 0).phase).toBe('settled')
})

it('A/B 轮流写较旧槽，最新损坏时回退到另一份', () => {
  const storage = new MemoryStorage()
  const base = sampleSession()
  const first = saveProgress(storage, { ...base, game: { ...base.game, score: 1 } }, { gameId: 'g1', savedAt: 10 })
  const second = saveProgress(storage, { ...base, game: { ...base.game, score: 2 } }, { gameId: 'g1', savedAt: 20 })
  const third = saveProgress(storage, { ...base, game: { ...base.game, score: 3 } }, { gameId: 'g1', savedAt: 30 })
  expect([first.slot, second.slot, third.slot]).toEqual(['A', 'B', 'A'])
  expect([first.snapshot.seq, second.snapshot.seq, third.snapshot.seq]).toEqual([1, 2, 3])

  const latest = loadProgress(storage)
  expect(latest.status).toBe('ok')
  expect(latest.slot).toBe('A')
  expect(latest.snapshot?.score).toBe(3)

  // 最新快照校验值损坏 → 回退到 B 的上一份
  const tampered = JSON.parse(storage.data.get(SAVE_KEYS.A)!) as Record<string, unknown>
  tampered.score = 999
  storage.data.set(SAVE_KEYS.A, JSON.stringify(tampered))
  const fallback = loadProgress(storage)
  expect(fallback.status).toBe('ok')
  expect(fallback.slot).toBe('B')
  expect(fallback.snapshot?.score).toBe(2)
})

it('两份都无效时报损坏，版本不兼容时不删原记录', () => {
  const storage = new MemoryStorage()
  storage.data.set(SAVE_KEYS.A, '{not json')
  storage.data.set(SAVE_KEYS.B, '{"a":1}')
  expect(loadProgress(storage).status).toBe('corrupt')

  const oldVersion = JSON.parse(JSON.stringify(serializeSession(sampleSession(), { gameId: 'g', seq: 1, savedAt: 0 }))) as Record<string, unknown>
  oldVersion.rulesVersion = '0.9.0'
  storage.data.set(SAVE_KEYS.A, JSON.stringify(oldVersion))
  storage.data.set(SAVE_KEYS.B, JSON.stringify(oldVersion))
  const before = JSON.stringify([...storage.data])
  expect(loadProgress(storage).status).toBe('incompatible')
  expect(JSON.stringify([...storage.data])).toBe(before)

  const brokenRange = JSON.parse(JSON.stringify(serializeSession(sampleSession(), { gameId: 'g', seq: 1, savedAt: 0 }))) as { board: number[][] }
  brokenRange.board.pop()
  storage.data.set(SAVE_KEYS.A, JSON.stringify(brokenRange))
  storage.data.set(SAVE_KEYS.B, JSON.stringify(brokenRange))
  expect(loadProgress(storage).status).toBe('corrupt')
  expect(loadProgress(new MemoryStorage()).status).toBe('none')
})

it('写入失败不抛出并返回 ok=false', () => {
  const storage = new MemoryStorage()
  storage.failSet = true
  const result = saveProgress(storage, sampleSession(), { gameId: 'g', savedAt: 0 })
  expect(result.ok).toBe(false)
  expect(result.snapshot.score).toBe(17)
  expect(loadProgress(storage).status).toBe('none')
})

it('重复恢复与再次保存不重复计分', () => {
  const storage = new MemoryStorage()
  const session = sampleSession()
  const saved = saveProgress(storage, session, { gameId: 'g', savedAt: 0 })
  const once = deserializeSession(saved.snapshot, 100)
  const twice = deserializeSession(saved.snapshot, 100)
  expect(once).toEqual(twice)
  expect(once.game.score).toBe(17)
  saveProgress(storage, once, { gameId: 'g', savedAt: 200 })
  const again = loadProgress(storage)
  expect(again.snapshot?.score).toBe(17)
  expect(again.snapshot?.steps).toBe(4)
})

it('偏好与历史最高另存，历史最高只取较大值', () => {
  const storage = new MemoryStorage()
  expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES)
  expect(DEFAULT_PREFERENCES).toEqual({ soundOn: true, musicOn: false, vibrationOn: false, reduceMotion: false })
  const prefs = { soundOn: false, musicOn: true, vibrationOn: true, reduceMotion: true }
  expect(savePreferences(storage, prefs)).toBe(true)
  expect(loadPreferences(storage)).toEqual(prefs)
  storage.data.set(SAVE_KEYS.preferences, '{bad')
  expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES)

  expect(loadRecords(storage)).toEqual(DEFAULT_RECORDS)
  const merged = mergeRecords({ bestScore: 100, bestMaxNumber: 10, bestMaxChain: 3, tutorialDone: false }, { score: 50, maxNumber: 12, maxChain: 2 })
  expect(merged).toEqual({ bestScore: 100, bestMaxNumber: 12, bestMaxChain: 3, tutorialDone: false })
  expect(mergeRecords(merged, { score: 100, maxNumber: 10, maxChain: 3 })).toEqual(merged)
  expect(mergeRecords(merged, { score: 0, maxNumber: 0, maxChain: 0, tutorialDone: true }))
    .toEqual({ bestScore: 100, bestMaxNumber: 12, bestMaxChain: 3, tutorialDone: true })
  expect(saveRecords(storage, merged)).toBe(true)
  expect(loadRecords(storage)).toEqual(merged)
  // 旧版记录缺少教学字段时按未完成处理
  storage.data.set(SAVE_KEYS.records, JSON.stringify({ bestScore: 8, bestMaxNumber: 5, bestMaxChain: 2 }))
  expect(loadRecords(storage)).toEqual({ bestScore: 8, bestMaxNumber: 5, bestMaxChain: 2, tutorialDone: false })

  storage.failSet = true
  expect(savePreferences(storage, prefs)).toBe(false)
  expect(saveRecords(storage, merged)).toBe(false)
})

it('教学步骤随快照恢复，完成后不再恢复为教学', () => {
  const base = createSession(20261224, 0)
  const tutorial = { ...base, tutorialStep: 2 as const }
  const snapshot = serializeSession(tutorial, { gameId: 'g-tutorial', seq: 1, savedAt: 0 })
  expect(snapshot.tutorialProgress).toBe(2)
  const restored = deserializeSession(snapshot, 100)
  expect(restored.tutorialStep).toBe(2)
  expect(restored.alarmHintShown).toBe(false)

  const done = serializeSession({ ...base, tutorialStep: 0 }, { gameId: 'g-tutorial', seq: 2, savedAt: 0 })
  expect(done.tutorialProgress).toBe(0)
  expect(deserializeSession(done, 100).tutorialStep).toBe(0)

  // 首次警报前 5 秒的提示在恢复后按剩余时间判断
  const alert = serializeSession({ ...base, alarm: { active: true, remainingMs: 18000, at: 0 } }, { gameId: 'g-tutorial', seq: 3, savedAt: 0 })
  expect(deserializeSession(alert, 100).alarmHintShown).toBe(false)
  const late = serializeSession({ ...base, alarm: { active: true, remainingMs: 14000, at: 0 } }, { gameId: 'g-tutorial', seq: 4, savedAt: 0 })
  expect(deserializeSession(late, 100).alarmHintShown).toBe(true)
})

it('暂停期间保存的警报剩余时间恢复后冻结至轻触', () => {
  const base = sampleSession()
  const paused = pauseSession(base, 1000)
  const snapshot = serializeSession(paused, { gameId: 'g', seq: 1, savedAt: 1000 })
  expect(snapshot.alarmActive).toBe(true)
  expect(snapshot.alarmRemainingMs).toBe(11345)
  const restored = deserializeSession(snapshot, 50000)
  expect(restored.paused).toBe(false)
  expect(restored.resumeWaiting).toBe(true)
  expect(restored.alarm).toEqual({ active: true, remainingMs: 11345, at: 50000 })
})
