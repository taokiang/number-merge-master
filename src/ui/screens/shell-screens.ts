import type { Preferences } from '../../game/save'
import type { Viewport } from '../components/board-layout'
import { drawNineSlice } from '../components/nine-slice'
import type { GameContext } from './game-screen'
import type { Picture } from './tutorial-board'

export type ShellButtonId =
  | 'home-start' | 'home-continue' | 'home-restart' | 'home-settings' | 'home-help'
  | 'confirm-cancel' | 'confirm-restart'
  | 'pause-continue' | 'pause-restart' | 'pause-exit' | 'pause-confirm-cancel' | 'pause-confirm-restart'
  | 'toggle-soundOn' | 'toggle-musicOn' | 'toggle-vibrationOn' | 'toggle-reduceMotion'
  | 'settings-replay' | 'settings-done' | 'settings-close'
  | 'help-close'

export interface ShellButton {
  readonly id: ShellButtonId
  readonly label: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

type Images = ReadonlyMap<string, Picture>

const PREF_ROWS: readonly { key: keyof Preferences; icon: string; label: string }[] = [
  { key: 'soundOn', icon: 'sound', label: '音效' },
  { key: 'musicOn', icon: 'music', label: '音乐' },
  { key: 'vibrationOn', icon: 'vibration', label: '触感' },
  { key: 'reduceMotion', icon: 'sparkle', label: '减少动态效果' }
]

function text(ctx: GameContext, value: string, x: number, y: number, size: number,
  fill = '#ffffff', stroke: string | null = '#183187') {
  ctx.font = 'bold ' + Math.round(size) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = Math.max(2, size * 0.16)
    ctx.strokeText(value, x, y)
  }
  ctx.fillStyle = fill
  ctx.fillText(value, x, y)
}

function grow(rect: Rect, min: number): Rect {
  const w = Math.max(rect.w, min)
  const h = Math.max(rect.h, min)
  return { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h }
}

function fromCenter(cx: number, cy: number, w: number, h: number): Rect {
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

function drawCover(ctx: GameContext, images: Images, v: Viewport, key: string) {
  const img = images.get(key)!
  const scale = Math.max(v.width / img.width, v.height / img.height)
  const w = img.width * scale
  const h = img.height * scale
  ctx.drawImage(img, v.width / 2 - w / 2, v.height / 2 - h / 2, w, h)
}

function panel(ctx: GameContext, images: Images, rect: Rect, s: number) {
  drawNineSlice(ctx, images.get('dialog')!, rect.x, rect.y, rect.w, rect.h, 84, 34 * s)
}

function drawButton(ctx: GameContext, images: Images, rect: Rect, label: string, kind: 'primary' | 'secondary', s: number) {
  ctx.drawImage(images.get(kind)!, rect.x, rect.y, rect.w, rect.h)
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, Math.max(16, 24 * s))
}

function toggleRow(ctx: GameContext, images: Images, rect: Rect, icon: string, label: string, on: boolean, s: number) {
  ctx.globalAlpha = 0.55
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h)
  ctx.globalAlpha = 1
  const iconSize = Math.min(rect.h - 6, 34 * s)
  ctx.drawImage(images.get(icon)!, rect.x + 8 * s, rect.y + (rect.h - iconSize) / 2, iconSize, iconSize)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold ' + Math.round(19 * s) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
  ctx.fillStyle = '#1e3a7a'
  ctx.fillText(label, rect.x + 14 * s + iconSize, rect.y + rect.h / 2)
  const swW = Math.min(rect.w * 0.25, 58 * s)
  const swH = swW * 187 / 300
  ctx.drawImage(images.get(on ? 'switchOn' : 'switchOff')!, rect.x + rect.w - swW - 6 * s, rect.y + (rect.h - swH) / 2, swW, swH)
}

function scaleFor(v: Viewport): number {
  return Math.min(1, (v.bottom - v.top) / 530, (v.right - v.left) / 360)
}

// 首页布局（已保存进度时主按钮为继续游戏，并排两个次按钮：重新开始、玩法说明）。
function homeLayout(v: Viewport, hasSave: boolean) {
  const width = v.right - v.left
  const available = v.bottom - v.top
  const k = Math.min(width / 390, available / 720)
  const cx = (v.left + v.right) / 2
  const top = v.top
  const gearSize = Math.max(44, 46 * k)
  const gear: Rect = { x: v.left + 14 * k, y: top + 4 * k, w: gearSize, h: gearSize }
  const title: Rect = fromCenter(cx, top + 128 * k, 260 * k, 260 * k * 748 / 1024)
  const merge: Rect = fromCenter(cx, top + 292 * k, 240 * k, 240 * k * 788 / 1024)
  const pill: Rect = fromCenter(cx, top + 444 * k, 256 * k, 50 * k)
  const primary: Rect = fromCenter(cx, top + (hasSave ? 552 : 556) * k, Math.max(200, 290 * k), Math.max(48, 74 * k))
  const secondaryH = Math.max(44, 42 * k)
  let secondary: { id: ShellButtonId; label: string; rect: Rect }[]
  let help: { id: ShellButtonId; label: string; rect: Rect }
  if (hasSave) {
    const w = Math.max(112, 136 * k)
    const gap = 12 * k
    const cy = top + 636 * k
    secondary = [
      { id: 'home-restart', label: '重新开始', rect: fromCenter(cx - w / 2 - gap / 2, cy, w, secondaryH) }
    ]
    help = { id: 'home-help', label: '玩法说明', rect: fromCenter(cx + w / 2 + gap / 2, cy, w, secondaryH) }
  } else {
    secondary = []
    help = { id: 'home-help', label: '玩法说明', rect: fromCenter(cx, top + 640 * k, Math.max(160, 200 * k), secondaryH) }
  }
  return { k, cx, top, gear, title, merge, pill, primary, secondary, help }
}

export function homeButtons(v: Viewport, state: { hasSave: boolean; confirmRestart: boolean }): ShellButton[] {
  if (state.confirmRestart) {
    const s = scaleFor(v)
    const cx = (v.left + v.right) / 2
    const cy = v.top + (v.bottom - v.top) / 2
    const w = Math.max(110, 130 * s)
    const h = Math.max(44, 48 * s)
    const gap = 14 * s
    return [
      { id: 'confirm-cancel', label: '取消', ...fromCenter(cx - w / 2 - gap / 2, cy + 36 * s, w, h) },
      { id: 'confirm-restart', label: '重新开始', ...fromCenter(cx + w / 2 + gap / 2, cy + 36 * s, w, h) }
    ]
  }
  const layout = homeLayout(v, state.hasSave)
  const buttons: ShellButton[] = [
    { id: 'home-settings', label: '', ...layout.gear },
    { id: state.hasSave ? 'home-continue' : 'home-start', label: state.hasSave ? '继续游戏' : '开始游戏', ...layout.primary },
    { id: 'home-help', label: '玩法说明', ...grow(layout.help.rect, 44) }
  ]
  for (const item of layout.secondary) buttons.push({ id: item.id, label: item.label, ...grow(item.rect, 44) })
  return buttons
}

function drawConfirm(ctx: GameContext, v: Viewport, images: Images, title: string, subtitle: string, buttons: ShellButton[], s: number) {
  ctx.globalAlpha = 0.62
  ctx.fillStyle = '#1a1340'
  ctx.fillRect(0, 0, v.width, v.height)
  ctx.globalAlpha = 1
  const cx = (v.left + v.right) / 2
  const cy = v.top + (v.bottom - v.top) / 2
  const w = Math.min(v.right - v.left - 24, 330 * s)
  const h = Math.min(v.bottom - v.top - 24, 230 * s)
  panel(ctx, images, fromCenter(cx, cy, w, h), s)
  text(ctx, title, cx, cy - 62 * s, 24 * s, '#1e3a7a', null)
  text(ctx, subtitle, cx, cy - 24 * s, 17 * s, '#39558f', null)
  for (const b of buttons) {
    drawButton(ctx, images, b, b.label, b.id === 'confirm-cancel' || b.id === 'pause-confirm-cancel' ? 'secondary' : 'primary', s)
  }
}

export function drawHomeScreen(ctx: GameContext, v: Viewport, images: Images,
  info: { hasSave: boolean; bestScore: number; notice: string; confirmRestart: boolean }) {
  drawCover(ctx, images, v, 'background')
  const layout = homeLayout(v, info.hasSave)
  const { k, cx, top } = layout
  ctx.drawImage(images.get('gear')!, layout.gear.x, layout.gear.y, layout.gear.w, layout.gear.h)
  const title = layout.title
  ctx.drawImage(images.get('title')!, title.x, title.y, title.w, title.h)
  const merge = layout.merge
  ctx.drawImage(images.get('merge')!, merge.x, merge.y, merge.w, merge.h)
  drawNineSlice(ctx, images.get('label')!, layout.pill.x, layout.pill.y, layout.pill.w, layout.pill.h, 40, 22 * k)
  const trophy = Math.max(26, 36 * k)
  ctx.drawImage(images.get('trophy')!, cx - layout.pill.w * 0.32, layout.pill.y + layout.pill.h / 2 - trophy / 2, trophy, trophy)
  text(ctx, '最高分 ' + info.bestScore, cx + 12 * k, layout.pill.y + layout.pill.h / 2, Math.max(16, 22 * k))
  const primary = layout.primary
  drawButton(ctx, images, primary, info.hasSave ? '继续游戏' : '开始游戏', 'primary', Math.max(0.8, k))
  for (const item of layout.secondary) drawButton(ctx, images, item.rect, item.label, 'secondary', Math.max(0.8, k))
  drawButton(ctx, images, layout.help.rect, layout.help.label, 'secondary', Math.max(0.8, k))
  if (info.notice) text(ctx, info.notice, cx, v.bottom - 10 * k, Math.max(13, 15 * k), '#ffe066')
  if (info.confirmRestart) {
    const s = scaleFor(v)
    const buttons = homeButtons(v, info)
    drawConfirm(ctx, v, images, '当前进度将丢失', '确定重新开始？', buttons, s)
  }
}

function panelGeometry(v: Viewport) {
  const s = scaleFor(v)
  const cx = (v.left + v.right) / 2
  const available = v.bottom - v.top
  const w = Math.min(v.right - v.left - 16, 330 * s)
  const h = Math.min(available - 12, Math.max(470, 500 * s))
  const top = v.top + (available - h) / 2
  return { s, cx, top, w, h }
}

function pauseLayout(v: Viewport) {
  const geo = panelGeometry(v)
  const { s, cx, top, w } = geo
  const badge = fromCenter(cx, top + 38 * s, 118 * s, 118 * s * 396 / 627)
  const rowH = Math.max(44, 42 * s)
  const rowStep = rowH + Math.max(2, 2 * s)
  const rowsTopCenter = top + 152 * s
  const rows: { id: ShellButtonId; key: keyof Preferences; icon: string; label: string; rect: Rect }[] = PREF_ROWS.slice(0, 3)
    .map((row, i) => ({
      id: ('toggle-' + row.key) as ShellButtonId,
      key: row.key,
      icon: row.icon,
      label: row.label,
      rect: fromCenter(cx, rowsTopCenter + i * rowStep, w - 44 * s, rowH)
    }))
  const rowsBottom = rowsTopCenter + 2 * rowStep + rowH / 2
  const gap = Math.max(10, 14 * s)
  const contH = Math.max(48, 56 * s)
  const contTop = rowsBottom + gap
  const restartH = Math.max(44, 48 * s)
  const restartTop = contTop + contH + Math.max(8, 11 * s)
  const exitH = Math.max(44, 46 * s)
  const exitTop = restartTop + restartH + Math.max(8, 10 * s)
  const buttons = {
    continue: { id: 'pause-continue' as const, label: '继续游戏', rect: fromCenter(cx, contTop + contH / 2, Math.min(w - 40 * s, 250 * s), contH) },
    restart: { id: 'pause-restart' as const, label: '重新开始', rect: fromCenter(cx, restartTop + restartH / 2, Math.min(w - 60 * s, 220 * s), restartH) },
    exit: { id: 'pause-exit' as const, label: '保存并退出', rect: fromCenter(cx, exitTop + exitH / 2, Math.min(w - 60 * s, 220 * s), exitH) }
  }
  return { geo, badge, rows, buttons }
}

export function pauseButtons(v: Viewport, confirmRestart: boolean): ShellButton[] {
  if (confirmRestart) {
    const s = scaleFor(v)
    const cx = (v.left + v.right) / 2
    const cy = v.top + (v.bottom - v.top) / 2
    const w = Math.max(110, 130 * s)
    const h = Math.max(44, 48 * s)
    const gap = 14 * s
    return [
      { id: 'pause-confirm-cancel', label: '取消', ...fromCenter(cx - w / 2 - gap / 2, cy + 36 * s, w, h) },
      { id: 'pause-confirm-restart', label: '重新开始', ...fromCenter(cx + w / 2 + gap / 2, cy + 36 * s, w, h) }
    ]
  }
  const layout = pauseLayout(v)
  return [
    ...layout.rows.map(row => ({ id: row.id, label: row.label, ...row.rect })),
    { id: layout.buttons.continue.id, label: layout.buttons.continue.label, ...layout.buttons.continue.rect },
    { id: layout.buttons.restart.id, label: layout.buttons.restart.label, ...layout.buttons.restart.rect },
    { id: layout.buttons.exit.id, label: layout.buttons.exit.label, ...layout.buttons.exit.rect }
  ]
}

export function drawPauseScreen(ctx: GameContext, v: Viewport, images: Images,
  preferences: Preferences, confirmRestart: boolean) {
  const { geo, badge, rows, buttons } = pauseLayout(v)
  const { s, cx, top, w, h } = geo
  ctx.globalAlpha = 0.62
  ctx.fillStyle = '#1a1340'
  ctx.fillRect(0, 0, v.width, v.height)
  ctx.globalAlpha = 1
  panel(ctx, images, { x: cx - w / 2, y: top, w, h }, s)
  ctx.drawImage(images.get('badgePause')!, badge.x, badge.y, badge.w, badge.h)
  text(ctx, '游戏暂停', cx, top + 98 * s, 32 * s, '#1e3a7a', null)
  for (const row of rows) toggleRow(ctx, images, row.rect, row.icon, row.label, preferences[row.key], s)
  drawButton(ctx, images, buttons.continue.rect, buttons.continue.label, 'primary', s)
  drawButton(ctx, images, buttons.restart.rect, buttons.restart.label, 'secondary', s)
  drawButton(ctx, images, buttons.exit.rect, buttons.exit.label, 'secondary', s)
  if (confirmRestart) {
    const confirmButtons = pauseButtons(v, true)
    drawConfirm(ctx, v, images, '当前进度将丢失', '确定重新开始？', confirmButtons, s)
  }
}

function settingsLayout(v: Viewport) {
  const geo = panelGeometry(v)
  const { s, cx, top, w } = geo
  const badge = fromCenter(cx, top + 38 * s, 112 * s, 112 * s * 396 / 627)
  const rowH = Math.max(44, 42 * s)
  const rowStep = rowH + Math.max(2, 2 * s)
  const rowsTopCenter = top + 148 * s
  const rows: { id: ShellButtonId; key: keyof Preferences; icon: string; label: string; rect: Rect }[] = PREF_ROWS
    .map((row, i) => ({
      id: ('toggle-' + row.key) as ShellButtonId,
      key: row.key,
      icon: row.icon,
      label: row.label,
      rect: fromCenter(cx, rowsTopCenter + i * rowStep, w - 44 * s, rowH)
    }))
  const rowsBottom = rowsTopCenter + 3 * rowStep + rowH / 2
  const gap = Math.max(8, 10 * s)
  const replayH = Math.max(44, 46 * s)
  const replayTop = rowsBottom + gap
  const doneH = Math.max(48, 54 * s)
  const doneTop = replayTop + replayH + gap
  const replay = { id: 'settings-replay' as const, label: '重看教学', rect: fromCenter(cx, replayTop + replayH / 2, Math.min(w - 44 * s, 250 * s), replayH) }
  const done = { id: 'settings-done' as const, label: '完成', rect: fromCenter(cx, doneTop + doneH / 2, Math.min(w - 40 * s, 250 * s), doneH) }
  const closeSize = Math.max(44, 46 * s)
  const close = { id: 'settings-close' as const, label: '关闭', rect: { x: cx + w / 2 - closeSize - 4 * s, y: top + 4 * s, w: closeSize, h: closeSize } }
  return { geo, badge, rows, replay, done, close }
}

export function settingsButtons(v: Viewport): ShellButton[] {
  const layout = settingsLayout(v)
  return [
    ...layout.rows.map(row => ({ id: row.id, label: row.label, ...row.rect })),
    { id: layout.replay.id, label: layout.replay.label, ...layout.replay.rect },
    { id: layout.done.id, label: layout.done.label, ...layout.done.rect },
    { id: layout.close.id, label: layout.close.label, ...grow(layout.close.rect, 44) }
  ]
}

export function drawSettingsScreen(ctx: GameContext, v: Viewport, images: Images, preferences: Preferences) {
  drawCover(ctx, images, v, 'background')
  const { geo, badge, rows, replay, done, close } = settingsLayout(v)
  const { s, cx, top, w, h } = geo
  panel(ctx, images, { x: cx - w / 2, y: top, w, h }, s)
  ctx.drawImage(images.get('badgeSettings')!, badge.x, badge.y, badge.w, badge.h)
  text(ctx, '游戏设置', cx, top + 98 * s, 32 * s, '#1e3a7a', null)
  ctx.drawImage(images.get('close')!, close.rect.x, close.rect.y, close.rect.w, close.rect.h)
  for (const row of rows) toggleRow(ctx, images, row.rect, row.icon, row.label, preferences[row.key], s)
  ctx.drawImage(images.get('secondary')!, replay.rect.x, replay.rect.y, replay.rect.w, replay.rect.h)
  const bookSize = Math.min(replay.rect.h - 10, 30 * s)
  if (images.has('book')) ctx.drawImage(images.get('book')!, replay.rect.x + 18 * s, replay.rect.y + (replay.rect.h - bookSize) / 2, bookSize, bookSize)
  text(ctx, replay.label, replay.rect.x + replay.rect.w / 2 + 10 * s, replay.rect.y + replay.rect.h / 2, Math.max(16, 22 * s))
  drawButton(ctx, images, done.rect, done.label, 'primary', s)
}

// 方块素材有效本体约占 208/224，绘制尺寸按本体反推。
const TILE_DRAW = 224 / 208

function roundRectFill(ctx: GameContext, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.fill()
}

function helpLayout(v: Viewport) {
  const geo = panelGeometry(v)
  const { s, cx, top } = geo
  const close = { id: 'help-close' as const, label: '知道了', rect: fromCenter(cx, top + 430 * s, 200 * s, Math.max(46, 52 * s)) }
  return { geo, close }
}

export function helpButtons(v: Viewport): ShellButton[] {
  const { close } = helpLayout(v)
  return [{ id: close.id, label: close.label, ...close.rect }]
}

// 玩法说明：上方两张图解卡（同数相叠 +1 / 没合成补一行），下方三条要点（21、警报救援、调序）。
export function drawHelpScreen(ctx: GameContext, v: Viewport, images: Images) {
  drawCover(ctx, images, v, 'background')
  const { geo, close } = helpLayout(v)
  const { s, cx, top, w, h } = geo
  const left = cx - w / 2
  panel(ctx, images, { x: left, y: top, w, h }, s)
  text(ctx, '玩法说明', cx, top + 52 * s, 30 * s, '#1e3a7a', null)

  const tile = (value: string, x: number, y: number, body: number) => {
    const size = body * TILE_DRAW * s
    ctx.drawImage(images.get(value)!, x - size / 2, y - size / 2, size, size)
  }
  const arrow = (x: number, y: number, width: number, deg: number) => {
    const img = images.get('arrow')!
    const height = width * img.height / img.width
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((deg * Math.PI) / 180)
    ctx.drawImage(img, -width / 2, -height / 2, width, height)
    ctx.restore()
  }
  const caption = (value: string, x: number, y: number, size: number, fill: string, align: 'left' | 'center' = 'center') => {
    ctx.font = 'bold ' + Math.round(size) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillStyle = fill
    ctx.fillText(value, x, y)
  }

  const pad = 20 * s
  const cardGap = 10 * s
  const cardW = (w - pad * 2 - cardGap) / 2
  const cardH = 104 * s
  const cardY = top + 86 * s
  const cardA = left + pad
  const cardB = cardA + cardW + cardGap
  ctx.fillStyle = '#eaf1ff'
  roundRectFill(ctx, cardA, cardY, cardW, cardH, 14 * s)
  roundRectFill(ctx, cardB, cardY, cardW, cardH, 14 * s)

  const stripY = cardY + 38 * s
  const line1 = cardY + 74 * s
  const line2 = cardY + 91 * s

  // 卡 A：1 + 1 → 2
  const ax = cardA + cardW / 2
  tile('1', ax - 42 * s, stripY, 27)
  tile('1', ax - 10 * s, stripY, 27)
  arrow(ax + 16 * s, stripY, 20 * s, 0)
  tile('2', ax + 42 * s, stripY, 27)
  caption('拖到相邻的相同数字', ax, line1, 13 * s, '#1e3a7a')
  caption('合成，数字 +1', ax, line2, 12 * s, '#54689a')

  // 卡 B：下一行 ↑ 2 1 3
  const bx = cardB + cardW / 2
  caption('下一行', bx, cardY + 14 * s, 10.5 * s, '#54689a')
  arrow(bx - 38 * s, stripY, 17 * s, -90)
  tile('2', bx - 20 * s, stripY, 23)
  tile('1', bx + 8 * s, stripY, 23)
  tile('3', bx + 36 * s, stripY, 23)
  caption('挪进空格没合成', bx, line1, 13 * s, '#1e3a7a')
  caption('底部补一行上来', bx, line2, 12 * s, '#54689a')

  // 三条要点
  const iconX = left + pad + 13 * s
  const textX = left + pad + 36 * s
  const warning = images.get('warning')!
  const warningW = 26 * s
  const warningH = warningW * warning.height / warning.width

  let y = top + 208 * s
  tile('21', iconX, y + 11 * s, 24)
  caption('两个 20 合成 21，自动收走得分', textX, y + 11 * s, 15 * s, '#1e3a7a', 'left')
  caption('数字越大、连合越多，得分越高', textX, y + 32 * s, 12.5 * s, '#54689a', 'left')

  y += 54 * s
  ctx.drawImage(warning, iconX - warningW / 2, y + 11 * s - warningH / 2, warningW, warningH)
  caption('顶行被占，20 秒内要清空', textX, y + 11 * s, 15 * s, '#1e3a7a', 'left')
  caption('清空顶行即解除；超时或补不上行', textX, y + 32 * s, 12.5 * s, '#54689a', 'left')
  caption('每局可救援 1 次，清掉最上面两行', textX, y + 50 * s, 12.5 * s, '#54689a', 'left')

  y += 72 * s
  tile('3', iconX, y + 11 * s, 24)
  caption('单步连合 3 次，得 1 次调序', textX, y + 11 * s, 15 * s, '#1e3a7a', 'left')
  caption('「调序」可交换「下一行」里两个数字', textX, y + 32 * s, 12.5 * s, '#54689a', 'left')

  drawButton(ctx, images, close.rect, close.label, 'primary', s)
}
