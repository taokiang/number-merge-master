// 生成微信小程序头像（144×144 PNG，≤2MB）及 512 高清版；复用游戏内方块素材，按参考图居中构图。
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'

const OUT = 'assets/icon'
// 方块素材 224×224 中有效方块区约 8..216，绘制尺寸按方块本体反推。
const TILE_SPAN = 208 / 224

const roundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const images = new Map()
const load = async (path) => {
  if (!images.has(path)) images.set(path, await loadImage(path))
  return images.get(path)
}

// 以 144×144 为设计坐标，u 为实际像素倍率。
async function render(u) {
  const size = Math.round(144 * u)
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // 背景：蓝紫糖果渐变 + 主角方块后方的蓝白聚光 + 底部压暗
  const bg = ctx.createLinearGradient(0, 0, size, size)
  bg.addColorStop(0, '#3558f5')
  bg.addColorStop(0.5, '#4b3ae6')
  bg.addColorStop(1, '#6a26c9')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, size, size)

  const spot = ctx.createRadialGradient(72 * u, 46 * u, 4 * u, 72 * u, 46 * u, 82 * u)
  spot.addColorStop(0, 'rgba(150,196,255,0.95)')
  spot.addColorStop(0.45, 'rgba(104,140,255,0.45)')
  spot.addColorStop(1, 'rgba(104,140,255,0)')
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, size, size)

  const shade = ctx.createLinearGradient(0, 78 * u, 0, 144 * u)
  shade.addColorStop(0, 'rgba(22,8,84,0)')
  shade.addColorStop(1, 'rgba(22,8,84,0.55)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, size, size)

  // 抽一个方块：先画白色描边底座（含投影/发光），再贴原图。
  const tile = async (name, cx, cy, body, deg, base) => {
    const img = await load(`assets/ui/tiles/tile-${name}.png`)
    const drawn = (body / TILE_SPAN) * u
    ctx.save()
    ctx.translate(cx * u, cy * u)
    ctx.rotate((deg * Math.PI) / 180)
    ctx.shadowColor = base.shadow
    ctx.shadowBlur = base.blur * u
    ctx.shadowOffsetY = (base.dy ?? 0) * u
    ctx.fillStyle = base.fill
    roundRect(ctx, -drawn / 2 - base.ring * u, -drawn / 2 - base.ring * u, drawn + base.ring * 2 * u, drawn + base.ring * 2 * u, (body * 0.2 + base.ring) * u)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.drawImage(img, -drawn / 2, -drawn / 2, drawn, drawn)
    ctx.restore()
  }

  // 主角方块「1」：白色描边 + 粉色光晕
  for (let i = 0; i < 2; i++) {
    await tile('01', 72, 50, 66, 0, { fill: '#fff3fc', ring: 3, shadow: 'rgba(255,104,224,0.95)', blur: 24 })
  }
  // 底部三块小方块：「2」「1」「3」，中间略低，两侧微倾
  await tile('02', 39, 102, 31, -8, { fill: '#ffffff', ring: 1.8, shadow: 'rgba(14,8,52,0.55)', blur: 6, dy: 3 })
  await tile('01', 72, 109, 33, 0, { fill: '#ffffff', ring: 1.8, shadow: 'rgba(14,8,52,0.55)', blur: 6, dy: 3 })
  await tile('03', 105, 102, 31, 8, { fill: '#ffffff', ring: 1.8, shadow: 'rgba(14,8,52,0.55)', blur: 6, dy: 3 })

  // 左上与右上金色星星
  const star = await load('assets/ui/icons/sparkle.png')
  ctx.save()
  ctx.shadowColor = 'rgba(255,214,90,0.85)'
  ctx.shadowBlur = 8 * u
  ctx.drawImage(star, 20 * u, 16 * u, 24 * u, 23.2 * u)
  ctx.drawImage(star, 108 * u, 52 * u, 13 * u, 12.6 * u)
  ctx.restore()

  return canvas
}

await mkdir(OUT, { recursive: true })

const big = await render(4) // 576 超采样后缩到 144，边缘更干净
const small = createCanvas(144, 144)
const sctx = small.getContext('2d')
sctx.imageSmoothingEnabled = true
sctx.imageSmoothingQuality = 'high'
sctx.drawImage(big, 0, 0, 144, 144)
const smallOut = `${OUT}/app-icon-144.png`
await writeFile(smallOut, small.toBuffer('image/png'))

const hdOut = `${OUT}/app-icon-512.png`
await writeFile(hdOut, (await render(512 / 144)).toBuffer('image/png'))

for (const file of [smallOut, hdOut]) {
  const buf = await readFile(file)
  const w = buf.readUInt32BE(16)
  const h = buf.readUInt32BE(20)
  const kb = ((await stat(file)).size / 1024).toFixed(1)
  console.log(`${file}  ${w}×${h}  PNG  ${kb} KB`)
  if (w !== h || buf.toString('ascii', 1, 4) !== 'PNG') throw new Error('输出校验失败: ' + file)
}
const gz = (await stat(smallOut)).size
if (gz > 2 * 1024 * 1024) throw new Error('144 图标超过 2MB')
