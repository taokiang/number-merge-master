// 微信类型包仅声明通用 RenderingContext，入口只依赖这组 2D 能力。
export interface StartupContext {
  fillStyle: string
  font: string
  textAlign: string
  fillRect(x: number, y: number, width: number, height: number): void
  fillText(text: string, x: number, y: number): void
}

export function drawStartup(ctx: StartupContext, width: number, height: number): void {
  ctx.fillStyle = '#4837c9'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.font = 'bold ' + Math.round(width / 12) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
  ctx.fillText('数字合成大师', width / 2, height / 2)
}
