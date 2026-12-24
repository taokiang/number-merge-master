import { writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { RULES } from '../src/config/rules'
import { DEFAULT_BOT_CONFIGS, runGame, summarize, type BotSummary, type GameMetrics } from '../src/sim/engine'

function arg(name: string, fallback: string): string {
  const prefix = '--' + name + '='
  const found = process.argv.find(item => item.startsWith(prefix))
  return found ? found.slice(prefix.length) : fallback
}

const seedCount = Number(arg('seeds', '1000'))
const thinkMs = Number(arg('thinkMs', '1000'))
const maxSteps = Number(arg('maxSteps', '300'))
const outPath = arg('out', 'docs/verification/d5-simulation.json')
const baseSeed = Number(arg('baseSeed', '1'))

const summaries: Record<string, BotSummary> = {}
const comparison = { sameSeeds: true, plannerVsNoReorder: {} as Record<string, unknown> }
for (const config of DEFAULT_BOT_CONFIGS) {
  const games: GameMetrics[] = []
  const started = Date.now()
  for (let i = 0; i < seedCount; i++) {
    const seed = (baseSeed + i) >>> 0 || 1
    games.push(runGame({ seed, bot: config.bot, useReorder: config.useReorder, thinkMs, maxSteps }))
    if ((i + 1) % 100 === 0 || i + 1 === seedCount) {
      console.log(`[${config.name}] ${i + 1}/${seedCount} (${((Date.now() - started) / 1000).toFixed(1)}s)`)
    }
  }
  summaries[config.name] = summarize(config.name, games)
}

const planner = summaries['planner']
const noReorder = summaries['planner-no-reorder']
if (planner && noReorder) {
  comparison.plannerVsNoReorder = {
    medianStepsDelta: planner.medianSteps - noReorder.medianSteps,
    avgScoreDelta: Math.round((planner.avgScore - noReorder.avgScore) * 100) / 100,
    rescueRateDelta: Math.round((planner.rescueRate - noReorder.rescueRate) * 1000) / 1000,
    failReasons: { planner: planner.failReasons, noReorder: noReorder.failReasons }
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  rulesVersion: RULES.version,
  rngAlgorithm: 'xorshift32-v1',
  seeds: seedCount,
  baseSeed,
  maxSteps,
  thinkMs,
  bots: summaries,
  comparison
}
await mkdir(dirname(outPath), { recursive: true })
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify({ summary: summaries, comparison }, null, 2))
