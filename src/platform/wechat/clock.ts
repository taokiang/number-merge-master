// 优先使用单调时钟，缺失时退回系统时间。
export function nowMs(): number {
  const perf = (globalThis as { performance?: { now?: () => number } }).performance
  if (perf && typeof perf.now === 'function') return perf.now()
  return Date.now()
}
