import { build } from 'esbuild'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFile, mkdir, copyFile, writeFile, readdir, stat, rm } from 'node:fs/promises'
import { AUDIO_FILES, renderWav } from './audio.mjs'

const project = JSON.parse(await readFile('project.config.json', 'utf8'))
const appid = process.env.WECHAT_APPID?.trim()
if (appid) {
  if (!/^wx[0-9a-f]{16}$/i.test(appid)) throw new Error('WECHAT_APPID 格式不正确')
  project.appid = appid
}

await mkdir('dist', { recursive: true })
await build({
  entryPoints: ['src/game.ts'],
  outfile: 'dist/game.js',
  bundle: true,
  platform: 'neutral',
  format: 'iife',
  target: 'es2018',
  logLevel: 'info'
})
await copyFile('src/game.json', 'dist/game.json')
await writeFile('dist/project.config.json', JSON.stringify(project, null, 2) + '\n')
console.log('微信小游戏导入目录 dist/，' + (project.appid === 'touristappid' ? '使用占位 AppID' : '使用项目 AppID'))

const assets = JSON.parse(await readFile('src/config/board-assets.json', 'utf8'))
const release = JSON.parse(await readFile('src/config/release-images.json', 'utf8'))
await rm('dist/assets/ui', { recursive: true, force: true })
for (const path of new Set(Object.values(assets))) {
  if (!/^[a-z]+\/[a-z0-9-]+\.(png|jpg)$/.test(path)) throw new Error('非法资源路径 ' + path)
  await mkdir('dist/assets/ui/' + path.split('/')[0], { recursive: true })
  const rule = release[path]
  const output = 'dist/assets/ui/' + path
  if (!rule) {
    await copyFile('assets/ui/' + path, output)
    continue
  }
  // 保留 assets/ui 母版，仅在发布副本按显示尺寸缩放宽高；未配置规则直接复制母版。
  const image = await loadImage('assets/ui/' + (rule.from ?? path))
  const width = Math.min(rule.width ?? image.width, image.width)
  const height = Math.max(1, Math.round(image.height * width / image.width))
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, width, height)
  const data = rule.format === 'jpeg'
    ? canvas.toBuffer('image/jpeg', rule.quality ?? 82)
    : canvas.toBuffer('image/png')
  await writeFile(output, data)
}

// 提示音与循环音乐在构建期合成，避免把母版或大音频打进包内。
await rm('dist/audio', { recursive: true, force: true })
await mkdir('dist/audio', { recursive: true })
for (const spec of AUDIO_FILES) await writeFile('dist/' + spec.path, renderWav(spec))

// 本地包体口径：dist 全部文件的磁盘字节数，未压缩，不含微信上传时的再压缩与代码保护。
let files = 0
let total = 0
const part = { image: 0, audio: 0, js: 0, json: 0 }
for (const entry of await readdir('dist', { recursive: true })) {
  const info = await stat('dist/' + entry)
  if (!info.isFile()) continue
  files += 1
  total += info.size
  const ext = entry.split('.').pop()
  if (ext === 'png' || ext === 'jpg') part.image += info.size
  else if (ext === 'wav') part.audio += info.size
  else if (ext === 'js' || ext === 'json') part[ext] += info.size
  else throw new Error('发现未分类的发布文件 ' + entry)
}
console.log(`本地包体：${files} 个文件，${total} 字节（图片 ${part.image} / 音频 ${part.audio} / JS ${part.js} / JSON ${part.json}），未压缩，不代表微信上传包大小`)
