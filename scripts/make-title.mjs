// 生成首页标题素材「数字叠叠升」（1024×748 透明 PNG，沿用旧标题的皇冠与蓝紫糖果风）。
// 输出 assets/ui/home/title.png，并生成 work/title-new-preview.png 供目视检查。
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFile, stat, writeFile } from 'node:fs/promises'

const W = 1024
const H = 748
const FONT = '"Hiragino Sans GB", "Heiti SC", "Microsoft YaHei", sans-serif'

const canvas = createCanvas(W, H)
const ctx = canvas.getContext('2d')
ctx.imageSmoothingEnabled = true
ctx.imageSmoothingQuality = 'high'
ctx.textAlign = 'center'
ctx.textBaseline = 'middle'
ctx.lineJoin = 'round'
ctx.lineCap = 'round'

function layoutText(text, cx, y, size, spacing) {
  ctx.font = `900 ${size}px ${FONT}`
  const chars = [...text]
  const widths = chars.map(ch => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1)
  let cursor = cx - total / 2
  return chars.map((ch, i) => {
    const center = cursor + widths[i] / 2
    cursor += widths[i] + spacing
    return { ch, x: center, y }
  })
}

function strokeAll(glyphs, color, width, offsetY = 0, glow = null) {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = width
  ctx.strokeStyle = color
  if (glow) {
    ctx.shadowColor = glow
    ctx.shadowBlur = 38
  }
  for (const g of glyphs) ctx.strokeText(g.ch, g.x, g.y + offsetY)
  ctx.restore()
}

function fillAll(glyphs, style, offsetY = 0) {
  ctx.save()
  ctx.fillStyle = style
  for (const g of glyphs) ctx.fillText(g.ch, g.x, g.y + offsetY)
  ctx.restore()
}

function linear(y, stops) {
  const grad = ctx.createLinearGradient(0, y - 115, 0, y + 115)
  for (const [offset, color] of stops) grad.addColorStop(offset, color)
  return grad
}

// 第一行「数字」：白字 + 蓝色描边/立体挤压 + 蓝光
const line1 = layoutText('数字', 512, 306, 204, 44)
strokeAll(line1, '#2f6dff', 30, 0, 'rgba(40,118,255,0.95)')
strokeAll(line1, '#2f6dff', 30, 0, 'rgba(40,118,255,0.85)')
for (let dy = 20; dy >= 2; dy -= 2) strokeAll(line1, '#0b2394', 30, dy)
strokeAll(line1, linear(306, [[0, '#2468ff'], [0.55, '#1745d8'], [1, '#0e2ca8']]), 30)
strokeAll(line1, '#63b8ff', 7, 0)
fillAll(line1, linear(306, [[0, '#ffffff'], [0.5, '#ffffff'], [0.82, '#e5f4ff'], [1, '#bfe0ff']]))

// 第二行「叠叠升」：金黄渐变 + 深橙立体 + 蓝光
const line2 = layoutText('叠叠升', 512, 566, 214, 18)
strokeAll(line2, '#1a4cf0', 28, 0, 'rgba(38,110,255,0.95)')
strokeAll(line2, '#1a4cf0', 28, 0, 'rgba(38,110,255,0.85)')
for (let dy = 20; dy >= 2; dy -= 2) strokeAll(line2, '#8f3600', 28, dy)
strokeAll(line2, linear(566, [[0, '#ffc21a'], [0.6, '#ff9500'], [1, '#e47000']]), 27)
fillAll(line2, linear(566, [[0, '#fff9b8'], [0.32, '#ffe53d'], [0.72, '#ffb400'], [1, '#ff8a00']]))

// 顶部皇冠（从旧标题保留的金色皇冠素材）
const crown = await loadImage('assets/title/crown.png')
ctx.save()
ctx.shadowColor = 'rgba(40,110,255,0.85)'
ctx.shadowBlur = 26
ctx.drawImage(crown, 512 - 132, 52, 264, 156)
ctx.restore()

// 两侧小星光，贴近糖果风
const sparkle = await loadImage('assets/ui/icons/sparkle.png')
ctx.save()
ctx.shadowColor = 'rgba(255,222,110,0.9)'
ctx.shadowBlur = 10
ctx.drawImage(sparkle, 176, 196, 46, 44)
ctx.drawImage(sparkle, 806, 214, 34, 33)
ctx.drawImage(sparkle, 842, 594, 42, 40)
ctx.restore()

await writeFile('assets/ui/home/title.png', canvas.toBuffer('image/png'))

// 预览：叠在首页背景上检查可读性
const bg = await loadImage('assets/ui/backgrounds/gradient.png')
const preview = createCanvas(780, 844)
const pctx = preview.getContext('2d')
const scale = Math.max(780 / bg.width, 844 / bg.height)
pctx.drawImage(bg, (780 - bg.width * scale) / 2, (844 - bg.height * scale) / 2, bg.width * scale, bg.height * scale)
pctx.drawImage(canvas, 390 - 160, 210, 320, 234)
await writeFile('work/title-new-preview.png', preview.toBuffer('image/png'))

const info = await stat('assets/ui/home/title.png')
const buf = await readFile('assets/ui/home/title.png')
const w = buf.readUInt32BE(16)
const h = buf.readUInt32BE(20)
console.log(`assets/ui/home/title.png  ${w}×${h}  PNG  ${(info.size / 1024).toFixed(1)} KB`)
if (w !== W || h !== H) throw new Error('标题尺寸校验失败')
