import { RULES } from '../../config/rules'
import type { Direction } from '../../core/input'
import type { MovePreview } from '../../game/move'
import type { Session } from '../../game/session'
import type { FailReason } from '../../game/state'
import { TUTORIAL_FOCUS, TUTORIAL_PROMPTS } from '../../game/tutorial'
import type { layout, Viewport } from '../components/board-layout'
import { drawNineSlice } from '../components/nine-slice'
import type { Picture } from './tutorial-board'

export interface GameContext {
  globalAlpha: number
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  lineJoin: string
  font: string
  textAlign: string
  textBaseline: string
  drawImage(image: Picture, x: number, y: number, w: number, h: number): void
  drawImage(image: Picture, sx: number, sy: number, sw: number, sh: number,
    dx: number, dy: number, dw: number, dh: number): void
  fillRect(x: number, y: number, w: number, h: number): void
  strokeRect(x: number, y: number, w: number, h: number): void
  fillText(text: string, x: number, y: number): void
  strokeText(text: string, x: number, y: number): void
  save(): void
  restore(): void
  translate(x: number, y: number): void
  scale(x: number, y: number): void
  rotate(angle: number): void
  beginPath(): void
  moveTo(x: number, y: number): void
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void
  closePath(): void
  fill(): void
}

export interface DragView {
  readonly from: number
  readonly direction: Direction | null
  readonly preview: MovePreview | null
}

export type ButtonId = 'confirm' | 'cancel' | 'rescue-accept' | 'rescue-decline' | 'restart' | 'home'

export interface UiRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface GameScreenUi {
  readonly drag: DragView | null
  readonly reorderActive: boolean
  readonly reorderFirst: number | null
  readonly notice: string
  readonly reorderHint: boolean
}

export interface ButtonRect {
  readonly id: ButtonId
  readonly label: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

type BoardLayout = ReturnType<typeof layout>

export function failReasonText(reason: FailReason | null): string {
  if (reason === 'timeout') return '没能及时清空顶行'
  if (reason === 'refill-blocked') return '顶行被挡住，无法再加一行'
  if (reason === 'no-moves') return '没有可走的步'
  return ''
}

function neighborIndex(from: number, direction: Direction | null): number {
  if (direction === null) return -1
  const row = Math.floor(from / RULES.cols)
  const col = from % RULES.cols
  const dr = direction === 'up' ? -1 : direction === 'down' ? 1 : 0
  const dc = direction === 'left' ? -1 : direction === 'right' ? 1 : 0
  const nr = row + dr
  const nc = col + dc
  if (nr < 0 || nr >= RULES.rows || nc < 0 || nc >= RULES.cols) return -1
  return nr * RULES.cols + nc
}

function centered(cx: number, cy: number, w: number, h: number): UiRect {
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

function rescueLayout(board: BoardLayout) {
  const { cx, top, unit: u } = board
  const bw = Math.max(200, 4.4 * u)
  const bh = Math.max(44, 0.74 * u)
  const declineW = Math.min(bw, Math.max(170, 3.8 * u))
  return {
    panel: { x: cx - 2.75 * u, y: top + 1.3 * u, w: 5.5 * u, h: 8.15 * u },
    accept: centered(cx, top + 7.02 * u, bw, bh),
    decline: centered(cx, top + 8.1 * u, declineW, bh)
  }
}

function settledLayout(board: BoardLayout) {
  const { cx, top, unit: u } = board
  const bh = Math.max(44, 0.74 * u)
  const homeH = Math.max(44, 0.68 * u)
  const bw = Math.max(200, 4.4 * u)
  const homeW = Math.min(bw, Math.max(170, 3.6 * u))
  return {
    panel: { x: cx - 2.75 * u, y: top + 1.4 * u, w: 5.5 * u, h: 7.1 * u },
    restart: centered(cx, top + 6.3 * u, bw, bh),
    home: centered(cx, top + 7.45 * u, homeW, homeH)
  }
}

// 按钮位置同时供绘制与命中使用；高度不低于 44 逻辑像素。
export function gameButtons(session: Session, board: BoardLayout): ButtonRect[] {
  const { cx, top, unit: u } = board
  const h = Math.max(44, 0.85 * u)
  const gap = Math.max(12, 0.3 * u)
  if (session.phase === 'confirm') {
    const w = Math.max(120, 2.1 * u)
    const y = top + 5.45 * u
    return [
      { id: 'cancel', label: '取消', x: cx - w - gap / 2, y, w, h },
      { id: 'confirm', label: '确认移位', x: cx + gap / 2, y, w, h }
    ]
  }
  if (session.phase === 'rescue') {
    const layout = rescueLayout(board)
    return [
      { id: 'rescue-accept', label: '清除最上面两行', ...layout.accept },
      { id: 'rescue-decline', label: '结束本局', ...layout.decline }
    ]
  }
  if (session.phase === 'settled') {
    const layout = settledLayout(board)
    return [
      { id: 'restart', label: '再来一局', ...layout.restart },
      { id: 'home', label: '回首页', ...layout.home }
    ]
  }
  return []
}

export function pauseRect(board: BoardLayout): UiRect {
  const { cx, top, unit: u } = board
  const size = Math.max(0.66 * u, 44)
  return { x: cx + 2.25 * u - size / 2, y: top + 1.34 * u - size / 2, w: size, h: size }
}

export function tutorialSkipRect(board: BoardLayout): UiRect {
  const { cx, top, unit: u } = board
  const w = Math.max(72, 1.35 * u)
  const h = Math.max(44, 0.72 * u)
  return centered(cx + 2.02 * u, top + 1.5 * u, w, h)
}

export function reorderRect(v: Viewport, board: BoardLayout): UiRect {
  const w = Math.max(108, 1.8 * board.unit)
  const h = 44
  const y = Math.min(board.top + 11.12 * board.unit - h / 2, v.bottom - h)
  return { x: v.left + Math.max(8, 0.25 * board.unit), y, w, h }
}

export function previewSlotRect(index: number, board: BoardLayout): UiRect {
  const size = Math.max(0.9 * board.unit, 44)
  const cx = board.cx + (index - 2) * board.unit
  const cy = board.top + 10.22 * board.unit
  return { x: cx - size / 2, y: cy - size / 2, w: size, h: size }
}

function hintText(session: Session, ui: GameScreenUi): string {
  if (session.phase !== 'playing') return ''
  if (session.tutorialStep > 0) return ''
  if (session.resumeWaiting) return '轻触棋盘继续'
  if (ui.notice) return ui.notice
  if (ui.reorderActive) return ui.reorderFirst === null ? '点两个预览格交换' : '再点另一个数字交换'
  const drag = ui.drag
  if (!drag) {
    if (ui.reorderHint && session.game.reorderTokens > 0) return '点「调序」交换预览数字'
    return '拖动数字方块'
  }
  if (!drag.preview) return drag.direction ? '不能移到那里' : '拖动到相邻格'
  if (drag.preview.kind === 'merge') return '可合成 +' + drag.preview.gained + ' 分'
  return drag.preview.kind === 'add-row' ? '将加一行' : '会触顶'
}

export function drawGameScreen(ctx: GameContext, v: Viewport, board: BoardLayout,
  images: ReadonlyMap<string, Picture>, session: Session, ui: GameScreenUi) {
  const { cx, top, unit: u, cells } = board
  const drag = ui.drag
  const tutorialStep = session.tutorialStep
  const tutorialActive = tutorialStep > 0
  const image = (key: string, x: number, y: number, w: number, h: number) =>
    ctx.drawImage(images.get(key)!, x, y, w, h)
  const center = (key: string, x: number, y: number, w: number, h = w) =>
    image(key, x - w / 2, y - h / 2, w, h)
  function label(text: string, x: number, y: number, size: number) {
    ctx.font = 'bold ' + Math.max(11, Math.round(u * size)) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.lineWidth = Math.max(2, u * 0.047)
    ctx.strokeText(text, x, y)
    ctx.fillText(text, x, y)
  }
  function plain(text: string, x: number, y: number, size: number, color: string, min = 11) {
    ctx.font = 'bold ' + Math.max(min, Math.round(u * size)) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
  }
  function dialogPanel(rect: UiRect) {
    const corner = Math.min(0.55 * u, Math.min(rect.w, rect.h) / 4)
    drawNineSlice(ctx, images.get('dialog')!, rect.x, rect.y, rect.w, rect.h, 84, corner)
  }

  const bg = images.get('background')!
  const scale = Math.max(v.width / bg.width, v.height / bg.height)
  center('background', v.width / 2, v.height / 2, bg.width * scale, bg.height * scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#183187'
  ctx.fillStyle = '#fff'

  center('score', cx, top + 0.51 * u, 5.85 * u, 1.08 * u)
  center('star', cx - 1.99 * u, top + 0.51 * u, 0.49 * u)
  label('本局 ' + session.game.score, cx - 1.13 * u, top + 0.53 * u, .33)
  center('trophy', cx + 0.18 * u, top + 0.51 * u, 0.5 * u)
  label('最高 ' + session.bestScore, cx + 1.16 * u, top + 0.53 * u, .33)
  if (tutorialActive) {
    const skip = tutorialSkipRect(board)
    if (images.has('secondary')) image('secondary', skip.x, skip.y, skip.w, skip.h)
    else { ctx.fillStyle = '#2f80f5'; ctx.fillRect(skip.x, skip.y, skip.w, skip.h); ctx.fillStyle = '#fff' }
    label('跳过', skip.x + skip.w / 2, skip.y + skip.h / 2, .24)
  } else if (images.has('pause') && session.phase === 'playing') {
    const pr = pauseRect(board)
    ctx.drawImage(images.get('pause')!, pr.x, pr.y, pr.w, pr.h)
  }

  const showAlarm = session.alarm.active && (session.phase === 'playing' || session.phase === 'confirm')
  if (showAlarm) {
    const seconds = Math.max(0, Math.ceil(session.alarm.remainingMs / 1000))
    const alertW = 3.9 * u
    const alertH = alertW * 167 / 968
    const alertY = top + 1.5 * u
    const alertX = cx - 0.3 * u
    if (images.has('alert')) center('alert', alertX, alertY, alertW, alertH)
    else { ctx.fillStyle = '#d81e2c'; ctx.fillRect(alertX - alertW / 2, alertY - alertH / 2, alertW, alertH) }
    if (images.has('warning')) center('warning', alertX - 1.34 * u, alertY, 0.34 * u, 0.34 * u * 187 / 300)
    const longHint = !session.alarmHintShown
    const title = longHint ? '清空最上面一行 ' : '清空顶行 '
    ctx.fillStyle = '#ffe066'
    ctx.strokeStyle = '#5c0d0d'
    label(title + seconds + '秒', alertX + 0.22 * u, alertY, longHint ? .23 : .29)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#183187'
  } else {
    label('最大数字 ' + session.game.maxNumber, cx, top + 1.34 * u, .29)
  }

  ctx.globalAlpha = .64
  const trayW = 5.67 * u, trayH = 7.49 * u
  drawNineSlice(ctx, images.get('tray')!, cx - trayW / 2, top + 5.4 * u - trayH / 2, trayW, trayH, 52, u * 0.3)
  ctx.globalAlpha = 1
  const dangerRow = session.alarm.active && (session.phase === 'playing' || session.phase === 'confirm')
  for (let i = 0; i < RULES.cols * RULES.rows; i++) {
    const cell = cells[i]!
    const value = session.game.board[Math.floor(i / RULES.cols)]?.[i % RULES.cols] ?? 0
    const x = cell.x + cell.size / 2
    const y = cell.y + cell.size / 2
    if (dangerRow && i < RULES.cols) {
      if (images.has('danger')) center('danger', x, y, u * .96)
      if (value) center(String(value), x, y, u * .96)
      else if (!images.has('danger')) {
        ctx.globalAlpha = .66
        center('empty', x, y, u * .96)
        ctx.globalAlpha = 1
      }
      continue
    }
    ctx.globalAlpha = value ? 1 : .66
    center(value ? String(value) : 'empty', x, y, u * .96)
    ctx.globalAlpha = 1
  }

  let source = -1
  let target = -1
  if (drag) {
    source = drag.from
    if (drag.direction && drag.preview) target = neighborIndex(drag.from, drag.direction)
  } else if (session.phase === 'confirm' && session.pending) {
    source = session.pending.from
    target = neighborIndex(session.pending.from, session.pending.direction)
  }
  for (const index of [source, target]) {
    const cell = index >= 0 ? cells[index] : undefined
    if (cell) center('focus', cell.x + cell.size / 2, cell.y + cell.size / 2, u * 1.08)
  }

  label('下一行', cx, top + 9.45 * u, .29)
  session.game.preview.forEach((n, i) => center(String(n), cx + (i - 2) * u, top + 10.22 * u, .8 * u))
  if (ui.reorderActive && ui.reorderFirst !== null) {
    center('focus', cx + (ui.reorderFirst - 2) * u, top + 10.22 * u, u)
  }
  const showReorderHint = ui.reorderHint && session.game.reorderTokens > 0 && !ui.reorderActive &&
    session.phase === 'playing' && !tutorialActive && !ui.drag
  if (session.phase === 'playing' && !tutorialActive && images.has('label')) {
    const rr = reorderRect(v, board)
    const disabled = session.game.reorderTokens <= 0 && !ui.reorderActive
    if (disabled) ctx.globalAlpha = 0.5
    drawNineSlice(ctx, images.get('label')!, rr.x, rr.y, rr.w, rr.h, 40, 20)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#183187'
    label(ui.reorderActive ? '取消调序' : '调序 ×' + session.game.reorderTokens, rr.x + rr.w / 2, rr.y + rr.h / 2, .26)
    ctx.globalAlpha = 1
    if (showReorderHint && images.has('hand')) {
      const handSize = 0.58 * u
      center('hand', rr.x + rr.w - 0.05 * u, rr.y + rr.h / 2, handSize, handSize * 290 / 300)
    }
  }

  if (tutorialActive) {
    const step = tutorialStep as 1 | 2 | 3 | 4
    for (const index of TUTORIAL_FOCUS[step]) {
      const cell = cells[index]
      if (cell) center('focus', cell.x + cell.size / 2, cell.y + cell.size / 2, u * 1.08)
    }
    if (step === 1 || step === 3 || step === 4) {
      const srcIdx = step === 3 ? 34 : 30
      const dstIdx = step === 3 ? 33 : 31
      const sc = cells[srcIdx]
      const dc = cells[dstIdx]
      if (sc && dc) {
        const sx = sc.x + sc.size / 2
        const sy = sc.y + sc.size / 2
        const dx = dc.x + dc.size / 2
        const dy = dc.y + dc.size / 2
        if (images.has('arrow')) {
          const arrowSize = 0.52 * u
          ctx.save()
          ctx.translate((sx + dx) / 2, (sy + dy) / 2)
          if (dx < sx) ctx.scale(-1, 1)
          ctx.drawImage(images.get('arrow')!, -arrowSize / 2, -arrowSize / 2, arrowSize, arrowSize * 290 / 300)
          ctx.restore()
        }
        if (images.has('hand')) {
          const handSize = 0.66 * u
          const hx = sx + (step === 3 ? -0.72 * u : -0.62 * u)
          const hy = sy + 0.26 * u
          image('hand', hx - handSize / 2, hy - handSize / 2, handSize, handSize * 290 / 300)
        }
      }
    }
    const twoLine = step === 2
    const bubbleW = 5.0 * u
    const bubbleH = (twoLine ? 1.62 : 1.38) * u
    const bubbleX = cx - bubbleW / 2
    const bubbleY = top + 4.45 * u - bubbleH / 2
    if (images.has('tutorial')) image('tutorial', bubbleX, bubbleY, bubbleW, bubbleH)
    else { ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fillRect(bubbleX, bubbleY, bubbleW, bubbleH) }
    const badgeW = 0.92 * u, badgeH = 0.4 * u
    if (images.has('secondary')) image('secondary', cx - badgeW / 2, bubbleY - 0.02 * u, badgeW, badgeH)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#183187'
    label(step + '/4', cx, bubbleY + badgeH / 2 - 0.02 * u, .22)
    plain(TUTORIAL_PROMPTS[step], cx, bubbleY + bubbleH * (twoLine ? 0.4 : 0.43), .23, '#16306e', 10)
    if (twoLine) plain('2 连锁 · 共 11 分', cx, bubbleY + bubbleH * 0.66, .2, '#d97a00', 10)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#183187'
  }

  const hint = hintText(session, ui)
  if (hint) {
    const shiftRight = showReorderHint && !ui.notice && !session.resumeWaiting
    label(hint, cx + (shiftRight ? 0.95 : 0.38) * u, top + 11.17 * u, .27)
  }

  if (session.phase === 'playing') return
  ctx.globalAlpha = .62
  ctx.fillStyle = '#1a1340'
  ctx.fillRect(0, 0, v.width, v.height)
  ctx.globalAlpha = 1
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#183187'

  if (session.phase === 'confirm') {
    const wbtn = Math.max(120, 2.1 * u)
    const gap = Math.max(12, 0.3 * u)
    const pw = Math.min(v.width - 16, Math.max(4.7 * u, 2 * wbtn + gap + 0.4 * u))
    dialogPanel({ x: cx - pw / 2, y: top + 3.0 * u, w: pw, h: 3.55 * u })
    if (images.has('warning')) center('warning', cx, top + 3.55 * u, 0.6 * u, 0.6 * u * 187 / 300)
    plain('会触顶', cx, top + 4.2 * u, .38, '#16306e')
    plain('确认移位？', cx, top + 4.78 * u, .25, '#2c4d8a')
    plain(session.resumeWaiting ? '轻触棋盘继续' : '取消不消耗操作，倒计时继续', cx, top + 5.14 * u, .175, '#5a6f9c', 10)
  } else if (session.phase === 'rescue') {
    const layout = rescueLayout(board)
    dialogPanel(layout.panel)
    if (images.has('badgeRevive')) center('badgeRevive', cx, top + 1.3 * u, 1.8 * u, 1.8 * u * 396 / 627)
    plain('免费复活', cx, top + 2.24 * u, .36, '#16306e')
    plain(failReasonText(session.game.failReason), cx, top + 2.72 * u, .19, '#b83b2e')
    plain('清除最上面两行，继续挑战！', cx, top + 3.02 * u, .185, '#2c4d8a')
    const cell = 0.44 * u
    const gx = cx - 2.5 * cell
    const gy = top + 3.18 * u
    for (let r = 0; r < RULES.rows; r++) {
      for (let c = 0; c < RULES.cols; c++) {
        const value = session.game.board[r]?.[c] ?? 0
        const mx = gx + (c + 0.5) * cell
        const my = gy + (r + 0.5) * cell
        if (r < RULES.rescueRows && images.has('danger')) center('danger', mx, my, cell * .94)
        if (value) center(String(value), mx, my, cell * .9)
        else if (r >= RULES.rescueRows || !images.has('danger')) {
          ctx.globalAlpha = .55
          center('empty', mx, my, cell * .9)
          ctx.globalAlpha = 1
        }
        if (r < RULES.rescueRows && images.has('danger')) {
          ctx.globalAlpha = .42
          center('danger', mx, my, cell * .94)
          ctx.globalAlpha = 1
        }
      }
    }
    if (images.has('particles')) {
      ctx.globalAlpha = .9
      center('particles', cx + 1.5 * u, gy + 0.5 * u, 0.9 * u, 0.9 * u * 355 / 365)
      center('sparkle', cx - 1.5 * u, gy + 0.2 * u, 0.38 * u)
      ctx.globalAlpha = 1
    }
    plain('每局仅限 1 次', cx, top + 6.44 * u, .185, '#25407a')
  } else {
    const layout = settledLayout(board)
    dialogPanel(layout.panel)
    if (images.has('badgeResults')) center('badgeResults', cx, top + 1.4 * u, 1.9 * u, 1.9 * u * 396 / 627)
    plain('本局结束', cx, top + 2.45 * u, .36, '#16306e')
    const newRecord = session.game.score > 0 && session.game.score >= session.bestScore
    plain(newRecord ? '新纪录！' : '本局得分', cx, top + 2.86 * u, .2, newRecord ? '#d97a00' : '#5a6f9c')
    ctx.font = 'bold ' + Math.max(18, Math.round(u * .55)) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.strokeStyle = '#16306e'
    ctx.lineWidth = Math.max(3, u * 0.075)
    ctx.strokeText(String(session.game.score), cx, top + 3.34 * u)
    ctx.fillStyle = '#ffd23f'
    ctx.fillText(String(session.game.score), cx, top + 3.34 * u)
    const pillW = 2.7 * u, pillH = 0.42 * u
    const pillRect = centered(cx, top + 3.94 * u, pillW, pillH)
    if (images.has('label')) drawNineSlice(ctx, images.get('label')!, pillRect.x, pillRect.y, pillRect.w, pillRect.h, 40, 16)
    plain('历史最高 ' + session.bestScore, cx, top + 3.94 * u, .21, '#25407a')
    plain('最大数字', cx - 1.25 * u, top + 4.58 * u, .18, '#5a6f9c')
    plain(String(session.game.maxNumber), cx - 1.25 * u, top + 5.02 * u, .32, '#16306e')
    plain('最高连锁', cx + 1.25 * u, top + 4.58 * u, .18, '#5a6f9c')
    plain(session.game.maxChain + ' 次', cx + 1.25 * u, top + 5.02 * u, .3, '#16306e')
    plain(failReasonText(session.game.failReason), cx, top + 5.55 * u, .2, '#b83b2e')
    plain('进度仅保存在当前设备', cx, layout.panel.y + layout.panel.h - 0.32 * u, .15, '#8a9bbd', 10)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#183187'
  }

  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#183187'
  for (const b of gameButtons(session, board)) {
    const primary = b.id === 'confirm' || b.id === 'rescue-accept' || b.id === 'restart'
    const key = primary ? 'primary' : 'secondary'
    if (images.has(key)) {
      ctx.globalAlpha = .97
      ctx.drawImage(images.get(key)!, b.x, b.y, b.w, b.h)
      ctx.globalAlpha = 1
      label(b.label, b.x + b.w / 2, b.y + b.h / 2, .27)
    } else {
      ctx.globalAlpha = .95
      ctx.fillStyle = primary ? '#2f80f5' : '#f4f7ff'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 2
      ctx.strokeRect(b.x, b.y, b.w, b.h)
      ctx.fillStyle = primary ? '#ffffff' : '#25407a'
      ctx.font = 'bold ' + Math.max(14, Math.round(u * 0.27)) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2)
      ctx.globalAlpha = 1
    }
  }
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#183187'
}
