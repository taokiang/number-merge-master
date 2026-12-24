import { build } from 'esbuild'
import { readFile, mkdir, copyFile, writeFile } from 'node:fs/promises'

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
for (const path of new Set(Object.values(assets))) {
  if (!/^[a-z]+\/[a-z0-9-]+\.png$/.test(path)) throw new Error('非法资源路径 ' + path)
  await mkdir('dist/assets/ui/' + path.split('/')[0], { recursive: true })
  await copyFile('assets/ui/' + path, 'dist/assets/ui/' + path)
}
