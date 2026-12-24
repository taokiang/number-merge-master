import paths from './config/board-assets.json'
import { RULES } from './config/rules'
import { directionFromDrag, type Direction } from './core/input'
import { previewMove, type MovePreview } from './game/move'
import { tutorialAllowsMove } from './game/tutorial'
import {
  DEFAULT_RECORDS, DEFAULT_PREFERENCES, deserializeSession, loadPreferences, loadProgress, loadRecords,
  mergeRecords, savePreferences, saveProgress, saveRecords, type Preferences, type Records, type Snapshot
} from './game/save'
import {
  acknowledgeResume, advanceTutorial, cancelConfirm, confirmMove, createSession, createTutorialSession,
  pauseSession, requestConfirm, rescueAccept, rescueDecline, resumeSession, reorderInSession,
  setHidden, skipTutorial, submitMove, tick, type Session
} from './game/session'
import { nowMs } from './platform/wechat/clock'
import { createFeedback } from './platform/wechat/feedback'
import { createWxStorage } from './platform/wechat/storage'
import { drawStartup, type StartupContext } from './platform/wechat/startup'
import { hitCell, layout } from './ui/components/board-layout'
import {
  drawGameScreen, gameButtons, pauseRect, previewSlotRect, reorderRect, tutorialSkipRect,
  type DragView, type GameContext, type GameScreenUi, type UiRect
} from './ui/screens/game-screen'
import {
  drawHelpScreen, drawHomeScreen, drawPauseScreen, drawSettingsScreen,
  helpButtons, homeButtons, pauseButtons, settingsButtons, type ShellButton, type ShellButtonId
} from './ui/screens/shell-screens'
import type { Picture } from './ui/screens/tutorial-board'

type Route = 'home' | 'game' | 'pause' | 'settings' | 'help'

const images = new Map<string, Picture>()
const storage = createWxStorage()
let ready = false
let failed = false
let view = { width: 0, height: 0, top: 0, bottom: 0, left: 0, right: 0 }
let board = layout(view)
let restartCount = 0
let gameSeq = 0
let route: Route = 'home'
let confirmRestart = false
let homeNotice = ''
let saveWarning = false
let notice = ''
let reorderMode = false
let reorderFirst: number | null = null
let gameId = ''
let prefs: Preferences = DEFAULT_PREFERENCES
let records: Records = DEFAULT_RECORDS
let snapshot: Snapshot | null = null
let session!: Session
let tutorialMode: 'first' | 'replay' | null = null
let tutorialAdvanceAt = 0
let replayReturnSession: Session | null = null
let reorderHint = false
let appHidden = false
const feedback = createFeedback(wx as unknown as Parameters<typeof createFeedback>[0], {
  sound: () => prefs.soundOn,
  music: () => prefs.musicOn,
  vibration: () => prefs.vibrationOn,
  hidden: () => appHidden || (typeof session !== 'undefined' && session.hidden)
})

interface DragState {
  id: number
  from: number
  startX: number
  startY: number
  direction: Direction | null
  preview: MovePreview | null
}
let drag: DragState | null = null

interface TouchPoint {
  readonly identifier?: number
  readonly clientX: number
  readonly clientY: number
}

interface TouchEventLike {
  readonly touches?: readonly TouchPoint[]
  readonly changedTouches?: readonly TouchPoint[]
}

function findTouch<T extends TouchPoint>(list: readonly T[] | undefined, id: number): T | undefined {
  if (!list) return undefined
  for (let i = 0; i < list.length; i++) {
    const touch = list[i]
    if (touch && (touch.identifier ?? 0) === id) return touch
  }
  return undefined
}

function nextSeed(): number {
  const offset = restartCount
  restartCount += 1
  return (Math.floor(Date.now()) + offset * 7919) >>> 0
}

function viewport() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
  const {windowWidth: width, windowHeight: height, safeArea, pixelRatio} = info
  const ratio = Math.min(2, Math.max(1, pixelRatio || 1))
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  ctx.scale(canvas.width/width, canvas.height/height)
  let top = safeArea?.top ?? 0
  try {
    const bottom = wx.getMenuButtonBoundingClientRect().bottom
    top = bottom > 0 ? Math.max(top,bottom) : top + 44
  } catch { top += 44 }
  return { width, height, top: top+4, bottom: Math.min(height,safeArea?.bottom ?? height)-4,
    left: safeArea?.left ?? 0, right: Math.min(width,safeArea?.right ?? width) }
}

function bestScoreNow(): number {
  return Math.max(records.bestScore, snapshot?.bestScore ?? 0, session ? session.bestScore : 0)
}

function activeSave(): boolean {
  return snapshot !== null && snapshot.phase !== 'settled'
}

function saveNow(): boolean {
  // 重看教学使用独立演示盘，不写存档、不改历史纪录与偏好。
  if (tutorialMode === 'replay') return true
  records = mergeRecords(records, {
    score: session.game.score, maxNumber: session.game.maxNumber, maxChain: session.game.maxChain
  })
  records = mergeRecords(records, { score: session.bestScore, maxNumber: 0, maxChain: 0 })
  saveRecords(storage, records)
  const result = saveProgress(storage, session, { gameId, savedAt: Math.round(Date.now()) })
  if (result.ok) {
    snapshot = result.snapshot
    saveWarning = false
  } else {
    saveWarning = true
  }
  return result.ok
}

function resetInteraction() {
  drag = null
  reorderMode = false
  reorderFirst = null
  notice = ''
  reorderHint = false
  confirmRestart = false
}

function startNewGame() {
  const now = nowMs()
  gameSeq += 1
  gameId = 'g' + Date.now().toString(36) + '-' + gameSeq
  const firstTutorial = !records.tutorialDone
  const seed = nextSeed()
  session = firstTutorial
    ? createTutorialSession(seed, now, bestScoreNow())
    : createSession(seed, now, bestScoreNow())
  tutorialMode = firstTutorial ? 'first' : null
  tutorialAdvanceAt = 0
  replayReturnSession = null
  route = 'game'
  homeNotice = ''
  resetInteraction()
  saveNow()
  render()
}

function continueGame() {
  if (!snapshot || snapshot.phase === 'settled') { startNewGame(); return }
  session = deserializeSession(snapshot, nowMs())
  if (session.bestScore < records.bestScore) session = { ...session, bestScore: records.bestScore }
  gameId = snapshot.gameId
  tutorialMode = session.tutorialStep > 0 ? 'first' : null
  tutorialAdvanceAt = session.tutorialStep === 2 ? nowMs() + 1200 : 0
  replayReturnSession = null
  route = 'game'
  homeNotice = ''
  resetInteraction()
  render()
}

function startReplayTutorial() {
  const now = nowMs()
  replayReturnSession = typeof session !== 'undefined' ? session : null
  session = createTutorialSession(1, now, 0)
  tutorialMode = 'replay'
  tutorialAdvanceAt = 0
  route = 'game'
  homeNotice = ''
  resetInteraction()
  render()
}

function skipCurrentTutorial() {
  if (session.tutorialStep === 0) return
  session = skipTutorial(session)
  tutorialAdvanceAt = 0
  drag = null
  reorderMode = false
  reorderFirst = null
  notice = ''
  if (tutorialMode === 'replay') {
    tutorialMode = null
    if (replayReturnSession) session = replayReturnSession
    replayReturnSession = null
    route = 'settings'
    render()
    return
  }
  tutorialMode = null
  records = { ...records, tutorialDone: true }
  saveRecords(storage, records)
  saveNow()
  render()
}

function playMoveFeedback(before: Session, preview: MovePreview | null) {
  const after = session
  const rounds = preview ? preview.rounds.length : 0
  const addedRow = after.game.rowsAdded > before.game.rowsAdded
  const got21 = after.game.count21 > before.game.count21
  if (addedRow) feedback.play('addrow')
  if (got21) feedback.play('win21')
  else if (rounds > 0) feedback.play('merge', 1 + 0.08 * Math.min(6, Math.max(0, rounds - 1)))
  if (got21) feedback.vibrate('medium')
  else if (rounds > 0 || addedRow) feedback.vibrate('light')
  if (!before.alarm.active && after.alarm.active) {
    feedback.play('alert')
    feedback.vibrate('medium')
  }
  if (after.game.reorderTokens > before.game.reorderTokens) reorderHint = true
  if (after.phase !== 'playing') { reorderMode = false; reorderFirst = null }
}

function handleAfterSubmit(before: Session, preview: MovePreview | null) {
  playMoveFeedback(before, preview)
  if (before.tutorialStep > 0 && session.tutorialStep === 0) {
    tutorialAdvanceAt = 0
    if (tutorialMode === 'replay') {
      tutorialMode = null
      if (replayReturnSession) session = replayReturnSession
      replayReturnSession = null
      route = 'settings'
      resetInteraction()
      return
    }
    tutorialMode = null
    records = { ...records, tutorialDone: true }
    saveRecords(storage, records)
    saveNow()
    return
  }
  if (session.tutorialStep === 2) {
    tutorialAdvanceAt = nowMs() + 1200
    saveNow()
    return
  }
  if (session.tutorialStep === 0) tutorialAdvanceAt = 0
  saveNow()
}

function enterPause() {
  const now = nowMs()
  session = pauseSession(session, now)
  if (session.phase !== 'playing') {
    resetInteraction()
    saveNow()
    render()
    return
  }
  resetInteraction()
  route = 'pause'
  saveNow()
  render()
}

function tileValue(index: number): number {
  return session.game.board[Math.floor(index / RULES.cols)]?.[index % RULES.cols] ?? 0
}

function insideBoard(x: number, y: number): boolean {
  const first = board.cells[0]
  const last = board.cells[board.cells.length - 1]
  if (!first || !last) return false
  return x >= first.x && x <= last.x + last.size && y >= first.y && y <= last.y + last.size
}

function cellSize(): number {
  return board.cells[0]?.size ?? board.unit * 0.91
}

function dragView(): DragView | null {
  return drag ? { from: drag.from, direction: drag.direction, preview: drag.preview } : null
}

function hitRect(rect: UiRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
}

function render() {
  if (ready && view.width <= view.height) {
    if (route === 'home') {
      drawHomeScreen(ctx, view, images, {
        hasSave: activeSave(), bestScore: bestScoreNow(),
        notice: homeNotice || (saveWarning ? '当前进度可能无法保存' : ''), confirmRestart
      })
      return
    }
    if (route === 'settings') {
      drawSettingsScreen(ctx, view, images, prefs)
      return
    }
    if (route === 'help') {
      drawHelpScreen(ctx, view, images)
      return
    }
    const ui: GameScreenUi = {
      drag: dragView(), reorderActive: reorderMode, reorderFirst,
      notice: notice || (saveWarning ? '当前进度可能无法保存' : ''),
      reorderHint
    }
    drawGameScreen(ctx, view, board, images, session, ui)
    if (route === 'pause') drawPauseScreen(ctx, view, images, prefs, confirmRestart)
    return
  }
  drawStartup(ctx, view.width, view.height)
  if (failed || view.width > view.height) {
    ctx.font = '16px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.fillText(failed ? '素材加载失败，轻触重试' : '请竖屏游戏', view.width/2, view.height/2+40)
  }
}

function resize() {
  view = viewport()
  board = layout(view)
  drag = null
  render()
}

async function load() {
  failed = false
  render()
  try {
    const entries = await Promise.all(Object.entries(paths).map(([key,path]) =>
      new Promise<[string, Picture]>((resolve,reject) => {
        const img = wx.createImage()
        img.onload = () => resolve([key,img])
        img.onerror = reject
        img.src = 'assets/ui/' + path
      })))
    for (const [key,img] of entries) images.set(key, img)
    ready = true
    feedback.syncMusic()
  } catch { failed = true }
  render()
}

function togglePreference(key: keyof Preferences) {
  prefs = { ...prefs, [key]: !prefs[key] }
  savePreferences(storage, prefs)
  if (key === 'musicOn') {
    if (prefs.musicOn) feedback.syncMusic()
    else feedback.stopMusic()
  }
  if (key === 'soundOn') {
    if (!prefs.soundOn) feedback.stopAll()
    if (prefs.musicOn) feedback.syncMusic()
  }
  if (prefs.soundOn) feedback.play('tap')
  render()
}

function shellAction(id: ShellButtonId) {
  if (id === 'home-start' || id === 'confirm-restart' || id === 'pause-confirm-restart') {
    startNewGame()
  } else if (id === 'home-continue') {
    continueGame()
  } else if (id === 'home-settings') {
    confirmRestart = false
    route = 'settings'
    render()
  } else if (id === 'home-help') {
    confirmRestart = false
    route = 'help'
    render()
  } else if (id === 'settings-replay') {
    startReplayTutorial()
  } else if (id === 'home-restart') {
    confirmRestart = true
    render()
  } else if (id === 'confirm-cancel') {
    confirmRestart = false
    render()
  } else if (id === 'settings-done' || id === 'settings-close' || id === 'help-close') {
    route = 'home'
    render()
  } else if (id === 'pause-continue') {
    session = resumeSession(session, nowMs())
    route = 'game'
    resetInteraction()
    render()
  } else if (id === 'pause-restart') {
    confirmRestart = true
    render()
  } else if (id === 'pause-confirm-cancel') {
    confirmRestart = false
    render()
  } else if (id === 'pause-exit') {
    saveNow()
    route = 'home'
    resetInteraction()
    render()
  } else if (id.startsWith('toggle-')) {
    const key = id.slice('toggle-'.length) as keyof Preferences
    if (key in prefs) togglePreference(key as keyof Preferences)
  }
}

function tapShell(buttons: readonly ShellButton[], x: number, y: number): boolean {
  const button = buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  if (!button) return false
  if (!button.id.startsWith('toggle-')) feedback.play('tap')
  shellAction(button.id)
  return true
}

function tapButton(x: number, y: number): boolean {
  const button = gameButtons(session, board).find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  if (!button) return false
  const now = nowMs()
  feedback.play('tap')
  if (button.id === 'confirm') {
    const before = session
    const pending = session.pending
    const pv = pending ? previewMove(session.game, pending.from, pending.direction) : null
    session = confirmMove(session, now)
    handleAfterSubmit(before, pv)
  } else if (button.id === 'cancel') {
    session = cancelConfirm(session, now)
  } else if (button.id === 'rescue-accept') {
    session = rescueAccept(session, now)
    if (session.phase !== 'playing') { reorderMode = false; reorderFirst = null }
    feedback.vibrate('light')
    saveNow()
  } else if (button.id === 'rescue-decline') {
    session = rescueDecline(session, now)
    reorderMode = false
    reorderFirst = null
    saveNow()
  } else if (button.id === 'restart') {
    startNewGame()
    return true
  } else {
    route = 'home'
    resetInteraction()
  }
  drag = null
  render()
  return true
}

function toggleReorder() {
  reorderHint = false
  if (reorderMode) {
    reorderMode = false
    reorderFirst = null
    notice = ''
    feedback.play('tap')
    render()
    return
  }
  if (session.game.reorderTokens <= 0) return
  reorderMode = true
  reorderFirst = null
  notice = ''
  feedback.play('tap')
  render()
}

function tapReorderSlot(slot: number) {
  const now = nowMs()
  feedback.play('tap')
  reorderHint = false
  if (reorderFirst === null) {
    reorderFirst = slot
    notice = ''
    render()
    return
  }
  if (reorderFirst === slot) {
    reorderFirst = null
    render()
    return
  }
  const outcome = reorderInSession(session, reorderFirst, slot, now)
  session = outcome.session
  if (outcome.applied) {
    reorderMode = false
    reorderFirst = null
    notice = ''
    saveNow()
  } else if (outcome.reason === 'same-value') {
    reorderFirst = null
    notice = '两个数字相同，无需交换'
  } else if (outcome.reason === 'no-tokens') {
    reorderMode = false
    reorderFirst = null
    notice = '调序次数不足'
  } else {
    reorderFirst = null
    notice = ''
  }
  if (session.phase !== 'playing') { reorderMode = false; reorderFirst = null }
  render()
}

function onTouchStart(event: TouchEventLike) {
  if (failed) { void load(); return }
  if (!ready || view.width > view.height) return
  const touches = event.touches
  if (!touches || touches.length !== 1) return
  const point = touches[0]
  if (!point) return
  const x = point.clientX
  const y = point.clientY
  if (route === 'home') {
    tapShell(homeButtons(view, { hasSave: activeSave(), confirmRestart }), x, y)
    return
  }
  if (route === 'settings') { tapShell(settingsButtons(view), x, y); return }
  if (route === 'help') { tapShell(helpButtons(view), x, y); return }
  if (route === 'pause') { tapShell(pauseButtons(view, confirmRestart), x, y); return }
  if (session.tutorialStep > 0) {
    if (hitRect(tutorialSkipRect(board), x, y)) {
      feedback.play('tap')
      skipCurrentTutorial()
      return
    }
    if (session.tutorialStep === 2 && session.phase === 'playing') {
      session = advanceTutorial(session)
      tutorialAdvanceAt = 0
      notice = ''
      saveNow()
      render()
      return
    }
    if (session.phase === 'playing') {
      if (drag) return
      const index = hitCell(board, x, y)
      if (index >= 0 && tileValue(index) !== 0) {
        notice = ''
        reorderHint = false
        drag = {
          id: point.identifier ?? 0, from: index, startX: x, startY: y,
          direction: null, preview: null
        }
        feedback.play('tap')
        feedback.vibrate('light')
        render()
      }
      return
    }
    tapButton(x, y)
    return
  }
  if (session.resumeWaiting) {
    if (insideBoard(x, y)) {
      session = acknowledgeResume(session, nowMs())
      render()
      return
    }
    if (session.phase === 'playing' && hitRect(pauseRect(board), x, y)) { enterPause(); return }
    return
  }
  if (session.phase === 'playing') {
    if (hitRect(pauseRect(board), x, y)) { feedback.play('tap'); enterPause(); return }
    if (hitRect(reorderRect(view, board), x, y)) { toggleReorder(); return }
    if (reorderMode) {
      for (let i = 0; i < RULES.cols; i++) {
        if (hitRect(previewSlotRect(i, board), x, y)) { tapReorderSlot(i); return }
      }
      return
    }
    if (drag) return
    const index = hitCell(board, x, y)
    if (index >= 0 && tileValue(index) !== 0) {
      notice = ''
      reorderHint = false
      drag = {
        id: point.identifier ?? 0, from: index, startX: x, startY: y,
        direction: null, preview: null
      }
      feedback.play('tap')
      feedback.vibrate('light')
      render()
    }
    return
  }
  tapButton(x, y)
}

function onTouchMove(event: TouchEventLike) {
  if (route !== 'game' || !drag || session.phase !== 'playing') return
  const id = drag.id
  let point = findTouch(event.touches, id) ?? findTouch(event.changedTouches, id)
  if (!point && event.touches && event.touches.length === 1) point = event.touches[0]
  if (!point) return
  const dx = point.clientX - drag.startX
  const dy = point.clientY - drag.startY
  const direction = insideBoard(point.clientX, point.clientY) ? directionFromDrag(dx, dy, cellSize()) : null
  if (direction === drag.direction) return
  const step = session.tutorialStep
  const blockedByTutorial = direction !== null && (step === 1 || step === 3) &&
    !tutorialAllowsMove(step, drag.from, direction)
  drag = {
    ...drag,
    direction,
    preview: direction && !blockedByTutorial ? previewMove(session.game, drag.from, direction) : null
  }
  render()
}

function onTouchEnd(event: TouchEventLike) {
  if (route !== 'game' || !drag) return
  const id = drag.id
  let point = findTouch(event.changedTouches, id) ?? findTouch(event.touches, id)
  if (!point && event.changedTouches && event.changedTouches.length === 1) {
    const only = event.changedTouches[0]
    if (only && only.identifier == null) point = only
  }
  if (!point) return
  const current = drag
  drag = null
  const now = nowMs()
  session = tick(session, now)
  if (session.phase !== 'playing') {
    if (session.phase !== 'confirm') { reorderMode = false; reorderFirst = null }
    saveNow()
    render()
    return
  }
  const dx = point.clientX - current.startX
  const dy = point.clientY - current.startY
  const direction = insideBoard(point.clientX, point.clientY) ? directionFromDrag(dx, dy, cellSize()) : null
  if (!direction) { render(); return }
  const step = session.tutorialStep
  if (step === 2) { render(); return }
  if ((step === 1 || step === 3) && !tutorialAllowsMove(step, current.from, direction)) {
    notice = ''
    render()
    return
  }
  const preview = previewMove(session.game, current.from, direction)
  if (!preview) { render(); return }
  if (preview.requiresConfirm) {
    session = requestConfirm(session, current.from, direction, now)
  } else {
    const before = session
    session = submitMove(session, current.from, direction, now)
    if (session.game.steps !== before.game.steps) handleAfterSubmit(before, preview)
  }
  render()
}

function onTouchCancel() {
  if (route !== 'game' || !drag) return
  drag = null
  const now = nowMs()
  const before = session.phase
  session = tick(session, now)
  if (session.phase !== before) {
    reorderMode = false
    reorderFirst = null
    saveNow()
  }
  render()
}

function statusKey(s: Session): string {
  const seconds = s.alarm.active ? Math.max(0, Math.ceil(s.alarm.remainingMs / 1000)) : ''
  return s.phase + '|' + seconds
}

// 部分真机环境要求触摸监听早于 wx.createCanvas() 注册。
wx.onTouchStart(onTouchStart)
wx.onTouchMove(onTouchMove)
wx.onTouchEnd(onTouchEnd)
wx.onTouchCancel(onTouchCancel)

const canvas = wx.createCanvas()
const raw = canvas.getContext('2d')
if (!raw) throw new Error('无法初始化微信小游戏 2D 画布')
const ctx = raw as GameContext & StartupContext & {scale(x:number,y:number):void}

view = viewport()
board = layout(view)
prefs = loadPreferences(storage)
records = loadRecords(storage)
const loaded = loadProgress(storage)
if (loaded.status === 'ok' && loaded.snapshot) {
  snapshot = loaded.snapshot
  records = mergeRecords(records, { score: loaded.snapshot.bestScore, maxNumber: 0, maxChain: 0 })
} else if (loaded.status === 'incompatible') {
  homeNotice = '旧存档版本不兼容，原记录已保留'
} else if (loaded.status === 'corrupt') {
  homeNotice = '存档无法读取，原记录已保留'
}

function alarmSeconds(s: Session): number {
  return s.alarm.active ? Math.max(0, Math.ceil(s.alarm.remainingMs / 1000)) : -1
}

setInterval(() => {
  if (!ready || failed || route !== 'game') return
  const now = nowMs()
  if (session.tutorialStep === 2 && tutorialAdvanceAt > 0 && now >= tutorialAdvanceAt && !session.hidden) {
    session = advanceTutorial(session)
    tutorialAdvanceAt = 0
    notice = ''
    saveNow()
    render()
  }
  const before = statusKey(session)
  const beforePhase = session.phase
  const beforeSeconds = alarmSeconds(session)
  session = tick(session, now)
  if (statusKey(session) === before) return
  if (session.phase !== beforePhase) drag = null
  if (session.phase !== 'playing') { reorderMode = false; reorderFirst = null }
  const seconds = alarmSeconds(session)
  if (session.alarm.active && seconds > 0 && seconds <= 5 && seconds !== beforeSeconds) feedback.play('tick')
  if (session.phase !== beforePhase || (session.alarm.active && !session.resumeWaiting)) saveNow()
  render()
}, 200)

wx.onWindowResize(resize)
wx.onHide(() => {
  appHidden = true
  feedback.stopAll()
  if (route !== 'game' && route !== 'pause') return
  session = setHidden(session, true, nowMs())
  drag = null
  saveNow()
})
wx.onShow(() => {
  appHidden = false
  if (route === 'game' || route === 'pause') {
    session = setHidden(session, false, nowMs())
    if (session.tutorialStep === 2) tutorialAdvanceAt = nowMs() + 1200
  }
  view = viewport()
  board = layout(view)
  drag = null
  if (ready && !failed) {
    render()
    feedback.syncMusic()
  }
})
void load()
