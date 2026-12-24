import { initialBoard, initialPreview } from '../../config/tutorial'
import type { layout, Viewport } from '../components/board-layout'
import { drawNineSlice } from '../components/nine-slice'

export interface Picture {width: number; height: number}
export interface BoardContext {
  globalAlpha: number
  fillStyle: string
  font: string
  textAlign: string
  textBaseline: string
  drawImage(image: Picture, x:number, y:number, w:number, h:number): void
  drawImage(image: Picture, sx:number, sy:number, sw:number, sh:number,
    dx:number, dy:number, dw:number, dh:number): void
  fillText(text:string, x:number, y:number):void
  strokeText(text:string, x:number, y:number):void
  strokeStyle: string
  lineWidth: number
  lineJoin: string
}
export function drawBoard(ctx: BoardContext, v: Viewport, board: ReturnType<typeof layout>,
  images: ReadonlyMap<string, Picture>, selected: number) {
  const {cx, top, unit: u, cells} = board
  const image = (key:string, x:number, y:number, w:number, h:number) =>
    ctx.drawImage(images.get(key)!, x, y, w, h)
  const center = (key:string, x:number, y:number, w:number, h = w) =>
    image(key, x-w/2, y-h/2, w, h)
  function label(text:string, x:number, y:number, size:number) {
    ctx.font = 'bold ' + Math.round(u*size) + 'px "PingFang SC", "Microsoft YaHei", "Heiti TC", sans-serif'
    ctx.lineWidth = u * 0.047
    ctx.strokeText(text, x, y)
    ctx.fillText(text, x, y)
  }
  const bg = images.get('background')!
  const scale = Math.max(v.width/bg.width, v.height/bg.height)
  center('background', v.width/2, v.height/2, bg.width*scale, bg.height*scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#183187'
  ctx.fillStyle = '#fff'
  center('score',cx,top+0.51*u,5.85*u,1.08*u)
  center('star',cx-1.99*u,top+0.51*u,.49*u)
  label('本局 0',cx-1.13*u,top+.53*u,.33)
  center('trophy',cx+.34*u,top+.51*u,.5*u)
  label('最高 0',cx+1.24*u,top+.53*u,.33)
  label('最大数字 4',cx,top+1.34*u,.29)
  ctx.globalAlpha = .64
  const trayW = 5.67 * u, trayH = 7.49 * u
  // 底板按九宫格绘制：四角保持 tray.png 原比例，圆角大小对齐设计稿；上下 padding 约 0.29u，避免遮住上方标题与「下一行」。
  drawNineSlice(ctx, images.get('tray')!, cx - trayW / 2, top + 5.4 * u - trayH / 2, trayW, trayH, 52, u * 0.3)
  ctx.globalAlpha = 1
  for (const [i,c] of cells.entries()) {
    const n = initialBoard[i]
    const x = c.x + c.size/2, y = c.y + c.size/2
    ctx.globalAlpha = n ? 1 : .66
    center(n ? String(n) : 'empty', x, y, u*.96)
    ctx.globalAlpha = 1
    if (i === selected) center('focus',x,y,u*1.08)
  }
  label('下一行',cx,top+9.45*u,.29)
  initialPreview.forEach((n,i) => center(String(n),cx+(i-2)*u,top+10.22*u,.8*u))
  label(selected < 0 ? '轻触数字方块' : '已选中 ' + initialBoard[selected],cx,top+11.17*u,.27)
}
