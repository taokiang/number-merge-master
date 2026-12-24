// 构建并运行三类机器人（另加禁用调序对照）的批量模拟，结果写入 docs/verification/d5-simulation.json。
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

await mkdir('work', { recursive: true })
const outfile = resolve('work/sim-run.mjs')
await build({
  entryPoints: ['scripts/sim-cli.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'warning'
})
const result = spawnSync(process.execPath, [outfile, ...process.argv.slice(2)], { stdio: 'inherit' })
process.exit(result.status ?? 1)
